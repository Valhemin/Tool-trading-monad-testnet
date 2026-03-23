const { ethers } = require("ethers");
const fs = require("fs");
const config = require("./config");
const logger = require("./logger");
const ContractManager = require("./contract-manager");
const WalletManager = require("./wallet-manager");
const TokenScanner = require("./token-scanner");

const ABIS = {
  ERC20: [
    "function balanceOf(address) view returns (uint256)",
    "function approve(address,uint256) returns (bool)",
    "function allowance(address,address) view returns (uint256)",
    "function decimals() view returns (uint8)",
    "function symbol() view returns (string)",
  ],
};

class TokenTrader {
  constructor() {
    this.walletManager = new WalletManager();
    this.contractManagers = [];
    this.tokenScanner = new TokenScanner();
  }

  // Helper to load config
  loadConfig() {
    try {
      const CONFIG_FILE = "./config.json";
      if (fs.existsSync(CONFIG_FILE)) {
        const data = fs.readFileSync(CONFIG_FILE, 'utf8');
        return JSON.parse(data);
      }
      return null;
    } catch (error) {
      logger.error(`Error loading configuration: ${error.message}`);
      return null;
    }
  }

  async initialize() {
    const wallets = await this.walletManager.initializeWallets();
    this.contractManagers = wallets.map(wallet => ({
      wallet,
      contractManager: new ContractManager(wallet.signer)
    }));
    return this.contractManagers.length > 0;
  }
  
  // Helper to select a subset of wallets
  selectWallets(percentage = 100) {
    if (percentage >= 100) return this.contractManagers;
    
    // Calculate how many wallets to select
    const walletCount = Math.max(1, Math.floor(this.contractManagers.length * percentage / 100));
    
    // Shuffle and select
    const shuffled = [...this.contractManagers].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, walletCount);
  }

  // New method to get token balances across all wallets
  async getTokenBalances(tokenAddress) {
    try {
      const provider = this.walletManager.provider;
      const tokenContract = new ethers.Contract(tokenAddress, ABIS.ERC20, provider);
      const symbol = await tokenContract.symbol();
      const decimals = await tokenContract.decimals();
      
      logger.info(`Fetching ${symbol} balances for all wallets...`);
      
      const walletBalances = [];
      let totalBalance = ethers.BigNumber.from(0);
      
      for (const { wallet } of this.contractManagers) {
        try {
          const { address } = wallet;
          const balance = await tokenContract.balanceOf(address);
          
          if (balance.gt(0)) {
            walletBalances.push({
              address,
              balance,
              formatted: ethers.utils.formatUnits(balance, decimals)
            });
            totalBalance = totalBalance.add(balance);
          }
        } catch (error) {
          logger.error(`Error fetching token balance for wallet ${wallet.address}: ${error.message}`);
        }
      }
      
      const totalFormatted = ethers.utils.formatUnits(totalBalance, decimals);
      logger.info(`Total ${symbol} balance across all wallets: ${totalFormatted}`);
      
      // Log individual wallet balances
      walletBalances.forEach(({ address, formatted }) => {
        logger.info(`Wallet ${address}: ${formatted} ${symbol}`);
      });
      
      return {
        symbol,
        decimals,
        walletBalances,
        totalBalance,
        totalFormatted
      };
    } catch (error) {
      logger.error(`Error getting token balances: ${error.message}`);
      return null;
    }
  }

  async buyToken(tokenAddress, amount, walletPercentage = 100) {
    // First get token info
    const provider = this.walletManager.provider;
    const tokenContract = new ethers.Contract(tokenAddress, ABIS.ERC20, provider);
    const decimals = await tokenContract.decimals();
    const symbol = await tokenContract.symbol();
    
    // Check if amount is a percentage
    const isPercentage = typeof amount === 'string' && amount.endsWith('%');
    let desiredTokenAmount = null;
    let percentageOfMonBalance = null;
    
    if (isPercentage) {
      // Remove the % sign and parse as a number
      percentageOfMonBalance = parseFloat(amount.slice(0, -1));
      logger.info(`Using ${percentageOfMonBalance}% of MON balance for purchase`);
    } else {
      // Parse as a regular token amount
      desiredTokenAmount = parseFloat(amount);
    }
    
    // GET REAL TOKEN PRICE FROM THE API
    logger.info(`Fetching current price for ${symbol} (${tokenAddress})...`);
    const tokenPriceData = await this.tokenScanner.getTokenPrice(tokenAddress);
    
    if (!tokenPriceData || !tokenPriceData.price) {
      logger.error(`Could not fetch price for token ${symbol}`);
      return { successCount: 0, failCount: 1 };
    }
    
    // Format numbers to avoid scientific notation
    function formatFullDecimal(num) {
      if (num === 0) return "0";
      
      if (Math.abs(num) < 0.000001) {
        let str = num.toFixed(20).replace(/\.?0+$/, "");
        str = str.replace(/(\.\d*?)0+$/, "$1");
        return str;
      }
      
      return num.toString();
    }
    
    // Calculate how much MON is needed to buy the desired amount of tokens
    const tokenPrice = parseFloat(tokenPriceData.price); // Price in MON per token
    
    // Format token price for display
    const formattedPrice = formatFullDecimal(tokenPrice);
    logger.info(`Current price of ${symbol}: ${formattedPrice} MON per token`);
    
    // Select wallets to use
    const walletsToUse = this.selectWallets(walletPercentage);
    const totalWallets = walletsToUse.length;
    
    // Get configuration for batch processing
    const configData = this.loadConfig();
    const batchSize = configData?.timingConfig?.walletBatchSize || 5; // Default to 5 wallets per batch
    
    // Prepare batches
    const batches = [];
    for (let i = 0; i < totalWallets; i += batchSize) {
      batches.push(walletsToUse.slice(i, i + batchSize));
    }
    
    let successCount = 0;
    let failCount = 0;
    
    // Process each batch
    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
      const batch = batches[batchIndex];
      logger.info(`Processing batch ${batchIndex + 1}/${batches.length} (${batch.length} wallets)`);
      
      // Process each wallet in batch
      for (let walletIndex = 0; walletIndex < batch.length; walletIndex++) {
        const { wallet, contractManager } = batch[walletIndex];
        
        try {
          const { signer, address, balance } = wallet;
          
          let walletMonAmount;
          let calculatedTokenAmount;
          
          if (isPercentage) {
            // Calculate MON amount based on percentage of wallet balance
            walletMonAmount = balance.mul(Math.floor(percentageOfMonBalance * 100)).div(10000);
            calculatedTokenAmount = parseFloat(ethers.utils.formatEther(walletMonAmount)) / tokenPrice;
            logger.info(`Using ${percentageOfMonBalance}% of wallet balance: ${ethers.utils.formatEther(walletMonAmount)} MON to buy approximately ${calculatedTokenAmount.toFixed(4)} ${symbol}`);
          } else {
            // Calculate MON amount based on desired token amount
            const monNeeded = desiredTokenAmount * tokenPrice;
            const formattedMonNeeded = formatFullDecimal(monNeeded);
            logger.info(`To buy ${desiredTokenAmount} ${symbol}, you need approximately ${formattedMonNeeded} MON`);
            
            try {
              // Convert to wei for transaction
              if (monNeeded < 0.000001) {
                const amountWei = ethers.utils.parseEther(amount);
                const priceScaled = tokenPrice * 1e18;
                walletMonAmount = amountWei.mul(Math.floor(priceScaled)).div(ethers.constants.WeiPerEther);
                logger.info(`Using scaled calculation for very small amounts: ${walletMonAmount.toString()} wei`);
              } else {
                walletMonAmount = ethers.utils.parseEther(formattedMonNeeded);
              }
              calculatedTokenAmount = desiredTokenAmount;
            } catch (error) {
              logger.error(`Error converting amount: ${error.message}`);
              walletMonAmount = ethers.utils.parseEther("0.000001");
              calculatedTokenAmount = 0.000001 / tokenPrice;
              logger.warn(`Falling back to minimum amount of 0.000001 MON, which would buy approximately ${calculatedTokenAmount.toFixed(8)} tokens`);
            }
          }
          
          // Check minimum MON amount
          const MIN_MON_AMOUNT = ethers.utils.parseEther("0.000001");
          if (walletMonAmount.lt(MIN_MON_AMOUNT)) {
            logger.warn(`MON amount is below minimum (${ethers.utils.formatEther(walletMonAmount)} MON). Using minimum 0.000001 MON.`);
            walletMonAmount = MIN_MON_AMOUNT;
            calculatedTokenAmount = 0.000001 / tokenPrice;
            logger.info(`This will buy approximately ${calculatedTokenAmount.toFixed(8)} ${symbol} tokens`);
          }
          
          // Check if there's enough balance
          if (balance.lt(walletMonAmount)) {
            // Try to adjust based on available balance
            if (balance.gt(ethers.utils.parseEther("0.01"))) {
              // Use 90% of available balance
              const adjustedMonAmount = balance.mul(90).div(100);
              const adjustedTokens = parseFloat(ethers.utils.formatEther(adjustedMonAmount)) / tokenPrice;
              logger.warn(`Insufficient balance. Adjusting purchase to ${adjustedTokens.toFixed(4)} tokens with ${ethers.utils.formatEther(adjustedMonAmount)} MON`);
              walletMonAmount = adjustedMonAmount;
              calculatedTokenAmount = adjustedTokens;
            } else {
              logger.warn(`Skipping ${address}: Insufficient balance (${ethers.utils.formatEther(balance)} MON)`);
              failCount++;
              continue;
            }
          }
          
          // Execute buy with calculated amount
          await this.executeBuy(contractManager, tokenAddress, address, walletMonAmount, MIN_MON_AMOUNT, tokenPrice, symbol, calculatedTokenAmount.toFixed(4));
          successCount++;
        } catch (error) {
          logger.error(`Error buying token for ${wallet.address}: ${error.message}`);
          failCount++;
        }
        
        // Add delay between wallets in the same batch
        if (walletIndex < batch.length - 1) {
          const delayBetweenWallets = configData?.timingConfig?.delayBetweenWallets || 500;
          logger.info(`Waiting ${delayBetweenWallets}ms before next wallet in batch...`);
          await new Promise(resolve => setTimeout(resolve, delayBetweenWallets));
        }
      }
      
      // Add delay between batches
      if (batchIndex < batches.length - 1) {
        const delayBetweenBatches = (configData?.timingConfig?.delayBetweenWallets || 500) * 2;
        logger.info(`Waiting ${delayBetweenBatches}ms before next batch...`);
        await new Promise(resolve => setTimeout(resolve, delayBetweenBatches));
      }
    }
    
    logger.info(`Purchases completed. Successes: ${successCount}, Failures: ${failCount}`);
    return { successCount, failCount };
  }

  // Helper method to execute the buy transaction
  async executeBuy(contractManager, tokenAddress, walletAddress, monAmount, minMonAmount, tokenPrice, symbol, desiredTokenAmount) {
    // Calculate expected tokens from this transaction
    const expectedTokens = parseFloat(ethers.utils.formatEther(monAmount)) / tokenPrice;
    
    const routerContract = contractManager.getRouterContract();
    const amountIn = monAmount;
    
    // Set minimum tokens to receive - typically 0 for AMM swaps
    // If we wanted to specify exact output, we would use a different router function
    const amountOutMin = 0;
    
    const fee = amountIn.mul(config.DEFAULT_FEE_PERCENT).div(100);
    const totalValue = amountIn.add(fee);
    const deadline = Math.floor(Date.now() / 1000) + config.TX_DEADLINE_HOURS * 3600;
    
    const randomGasLimit = this.walletManager.getRandomGasLimit(
      config.gas.BUY_GAS_LIMIT_MIN,
      config.gas.BUY_GAS_LIMIT_MAX
    );
    const adjustedFee = await this.walletManager.getAdjustedGasFee();
    
    logger.info(`Buying approximately ${expectedTokens.toFixed(2)} ${symbol} tokens with wallet ${walletAddress} (target: ${desiredTokenAmount})`);

    const tx = await routerContract.protectBuy(
      amountIn,
      amountOutMin,
      fee,
      tokenAddress,
      walletAddress,
      deadline,
      {
        value: totalValue,
        gasLimit: randomGasLimit,
        maxFeePerGas: adjustedFee,
        maxPriorityFeePerGas: adjustedFee,
      }
    );

    logger.info(`Transaction sent: ${config.chain.TX_EXPLORER}${tx.hash}`);
    const receipt = await tx.wait();
    
    // Attempt to get the actual tokens received
    try {
      // Find the transfer event from the DEX to the user
      // Unfortunately, this is beyond what we can do here without the DEX's contract ABI
      // So we'll just log the success message
      logger.success(`Purchase confirmed for ${walletAddress} in block ${receipt.blockNumber}. Expected ~${expectedTokens.toFixed(2)} ${symbol} tokens.`);
      
      // Check actual token balance after purchase
      try {
        const tokenContract = new ethers.Contract(tokenAddress, ABIS.ERC20, this.walletManager.provider);
        const tokenBalance = await tokenContract.balanceOf(walletAddress);
        logger.info(`Current ${symbol} balance for ${walletAddress}: ${ethers.utils.formatUnits(tokenBalance, await tokenContract.decimals())}`);
      } catch (balanceError) {
        logger.warn(`Could not fetch current token balance: ${balanceError.message}`);
      }
    } catch (eventError) {
      logger.warn(`Could not determine exact tokens received: ${eventError.message}`);
    }
  }

  async sellToken(tokenAddress, amount = null, walletPercentage = 100) {
    // Get token info
    const provider = this.walletManager.provider;
    try {
      const tokenContract = new ethers.Contract(tokenAddress, ABIS.ERC20, provider);
      const symbol = await tokenContract.symbol();
      const decimals = await tokenContract.decimals();
      
      // Check if amount is a percentage
      const isPercentage = amount !== null && typeof amount === 'string' && amount.endsWith('%');
      let percentageOfTokenBalance = null;
      
      if (isPercentage) {
        // Remove the % sign and parse as a number
        percentageOfTokenBalance = parseFloat(amount.slice(0, -1));
        logger.info(`Will sell ${percentageOfTokenBalance}% of token balance from each wallet`);
        // Percentage is handled per wallet, not a null amount
        amount = "percentage"; // Just a marker to indicate we're not selling entire balance
      }
      
      let successCount = 0;
      let failCount = 0;
      
      // Select wallets to use
      const walletsToUse = this.selectWallets(walletPercentage);
      logger.info(`Starting sale of ${symbol} token with ${walletsToUse.length} of ${this.contractManagers.length} wallets`);
      
      if (isPercentage) {
        logger.info(`Sell amount: ${percentageOfTokenBalance}% of each wallet's balance`);
      } else {
        logger.info(`Sell amount: ${amount === null ? "ENTIRE BALANCE" : amount + " " + symbol}`);
      }
      
      // Get configuration for batch processing
      const configData = this.loadConfig();
      const batchSize = configData?.timingConfig?.walletBatchSize || 5; // Default to 5 wallets per batch
      
      // Prepare batches
      const batches = [];
      for (let i = 0; i < walletsToUse.length; i += batchSize) {
        batches.push(walletsToUse.slice(i, i + batchSize));
      }
      
      // Process each batch
      for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];
        logger.info(`Processing batch ${batchIndex + 1}/${batches.length} (${batch.length} wallets)`);
        
        // Process each wallet in batch
        for (let walletIndex = 0; walletIndex < batch.length; walletIndex++) {
          const { wallet, contractManager } = batch[walletIndex];
          
          try {
            const { signer, address } = wallet;
            const walletTokenContract = contractManager.getTokenContract(tokenAddress);
            
            // Get token balance
            const tokenBalance = await walletTokenContract.balanceOf(address);
            
            if (tokenBalance.lte(0)) {
              logger.warn(`Skipping ${address}: No balance of ${symbol} token`);
              continue;
            }
            
            let sellAmount;
            if (isPercentage) {
              // Calculate the sell amount based on percentage of token balance
              sellAmount = tokenBalance.mul(Math.floor(percentageOfTokenBalance * 100)).div(10000);
              logger.info(`Selling ${percentageOfTokenBalance}% (${ethers.utils.formatUnits(sellAmount, decimals)} ${symbol}) of balance from ${address}`);
            } else if (amount === null || amount === undefined || amount === '') {
              // Sell entire balance
              sellAmount = tokenBalance;
              logger.info(`Selling entire balance (${ethers.utils.formatUnits(sellAmount, decimals)} ${symbol}) from ${address}`);
            } else {
              // Sell specific amount
              sellAmount = ethers.utils.parseUnits(amount.toString(), decimals);
              if (sellAmount.gt(tokenBalance)) {
                logger.warn(`${address}: Amount to sell (${amount}) is greater than balance (${ethers.utils.formatUnits(tokenBalance, decimals)} ${symbol})`);
                sellAmount = tokenBalance;
              }
              logger.info(`Selling ${ethers.utils.formatUnits(sellAmount, decimals)} ${symbol} from ${address}`);
            }
            
            // Skip if sell amount is zero
            if (sellAmount.lte(0)) {
              logger.warn(`Skipping ${address}: Calculated sell amount is zero or negative`);
              continue;
            }
            
            // Approve router to spend tokens
            await contractManager.approveRouter(tokenAddress);
            
            const routerContract = contractManager.getRouterContract();
            const amountIn = sellAmount;
            const amountOutMin = 0;
            const deadline = Math.floor(Date.now() / 1000) + config.TX_DEADLINE_HOURS * 3600;
            
            const adjustedFee = await this.walletManager.getAdjustedGasFee();
            
            const tx = await routerContract.protectSell(
              amountIn,
              amountOutMin,
              tokenAddress,
              address,
              deadline,
              {
                gasLimit: config.gas.SELL_GAS_LIMIT,
                maxFeePerGas: adjustedFee,
                maxPriorityFeePerGas: adjustedFee,
              }
            );
            
            logger.info(`Sell transaction sent: ${config.chain.TX_EXPLORER}${tx.hash}`);
            const receipt = await tx.wait();
            logger.success(`Sale confirmed for ${address} in block ${receipt.blockNumber}`);
            successCount++;
          } catch (error) {
            logger.error(`Error selling token for ${wallet.address}: ${error.message}`);
            failCount++;
          }
          
          // Add delay between wallets in the same batch
          if (walletIndex < batch.length - 1) {
            const delayBetweenWallets = configData?.timingConfig?.delayBetweenWallets || 500;
            logger.info(`Waiting ${delayBetweenWallets}ms before next wallet in batch...`);
            await new Promise(resolve => setTimeout(resolve, delayBetweenWallets));
          }
        }
        
        // Add delay between batches
        if (batchIndex < batches.length - 1) {
          const delayBetweenBatches = (configData?.timingConfig?.delayBetweenWallets || 500) * 2;
          logger.info(`Waiting ${delayBetweenBatches}ms before next batch...`);
          await new Promise(resolve => setTimeout(resolve, delayBetweenBatches));
        }
      }
      
      logger.info(`Sales completed. Successes: ${successCount}, Failures: ${failCount}`);
      return { successCount, failCount };
    } catch (error) {
      logger.error(`Error getting token info: ${error.message}`);
      return { successCount: 0, failCount: 1 };
    }
  }
}

module.exports = TokenTrader;
