const fs = require("fs");
const { ethers } = require("ethers");
const config = require("./modules/config");
const logger = require("./modules/logger");
const TokenTrader = require("./modules/token-trader");

// Path to the configuration file
const CONFIG_FILE = "./config.json";

async function displayHelp() {
  console.log(`
  Nextgen Token Trader

  Usage: 
    node trader.js [command] [token-address] [amount]

  Commands:
    buy  [token-address] [amount]  - Buy tokens with all wallets
    sell [token-address] [amount]  - Sell tokens from all wallets
    balance [token-address]        - View token balances across all wallets
    
  Amount formats:
    - Regular number (5)       : Buy/sell exactly 5 tokens
    - Percentage (10%)         : For buy: Use 10% of MON balance for purchase
                               : For sell: Sell 10% of token balance
    - Not specified for sell   : Sells entire token balance
    
  Examples:
    node trader.js buy 0x1234...5678 10    - Buy 10 tokens with all wallets
    node trader.js buy 0x1234...5678 10%   - Use 10% of each wallet's MON balance to buy tokens
    node trader.js sell 0x1234...5678      - Sell entire balance of the specified token
    node trader.js sell 0x1234...5678 10   - Sell exactly 10 tokens
    node trader.js sell 0x1234...5678 25%  - Sell 25% of token balance from each wallet
    node trader.js balance 0x1234...5678   - Show token balances for all wallets
    
  If no command-line arguments are provided, the tool will use settings from config.json
  `);
}

function loadConfiguration() {
  try {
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

function saveConfiguration(configData) {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(configData, null, 2));
    logger.info(`Configuration saved to ${CONFIG_FILE}`);
  } catch (error) {
    logger.error(`Error saving configuration: ${error.message}`);
  }
}

async function main() {
  try {
    // Use configData in the banner
    const configData = loadConfiguration();
    logger.showBanner("Nextgen Token Trader", config, { configData });
    
    let mode, tokenAddress, amount;
    const args = process.argv.slice(2);
    
    // Check if we're using command-line arguments
    if (args.length >= 2) {
      mode = args[0];
      tokenAddress = args[1];
      amount = args[2];
      
      // Special handling for balance command
      if (mode === 'balance') {
        // Initialize trader
        const tokenTrader = new TokenTrader();
        const initialized = await tokenTrader.initialize();
        
        if (!initialized) {
          logger.error("Could not initialize wallets. Please check your keys.txt file");
          return;
        }
        
        await tokenTrader.getTokenBalances(tokenAddress);
        return;
      }
      
      // For buy/sell commands
      if (mode === 'buy' || mode === 'sell') {
        // Default amount handling
        if (!amount && mode === 'buy') {
          amount = "10";  // Default to 10 tokens for buy
        }
        
        // Save the current configuration for future use
        const configData = { 
          operationMode: mode, 
          tokenAddress, 
          tradingConfig: {
            buyAmount: amount || "10",
            sellAmount: amount || "10",
            useRandomAmount: false,
            walletPercentage: 100,
            monPerToken: 0.1
          },
          // ...existing timingConfig...
          autoStart: false 
        };
        saveConfiguration(configData);
      } else if (mode !== 'balance') {
        logger.error(`Invalid mode: ${mode}. Must be "buy", "sell", or "balance"`);
        await displayHelp();
        return;
      }
    } else {
      // Use config file
      const configData = loadConfiguration();
      
      if (!configData) {
        logger.info("No configuration found. Creating default config.json");
        const defaultConfig = { 
          operationMode: "buy", 
          tokenAddress: "0x0000000000000000000000000000000000000000",
          tradingConfig: {
            buyAmount: "0.5",
            sellAmount: "0.5",
            useRandomAmount: false,
            walletPercentage: 100,
            monPerToken: 0.1  // Add default conversion rate
          },
          timingConfig: {
            delayBetweenWallets: 500,
            delayBetweenOperations: 10000,
            randomizeDelay: false
          },
          autoStart: false
        };
        saveConfiguration(defaultConfig);
        logger.info("Please edit config.json with your desired settings");
        return;
      }
      
      // Use new format only
      mode = configData.operationMode;
      tokenAddress = configData.tokenAddress;
      
      // Support "balance" operation mode from config file
      if (mode === 'balance') {
        logger.info(`Checking token balances for ${tokenAddress} from config`);
      } else if (mode === 'buy') {
        amount = configData.tradingConfig?.buyAmount;
        logger.info(`Will buy ${amount} of token ${tokenAddress}`);
      } else if (mode === 'sell') {
        amount = configData.tradingConfig?.sellEntireBalance ? 
          null : configData.tradingConfig?.sellAmount;
        logger.info(`Will sell ${amount || "ALL"} of token ${tokenAddress}`);
      } else {
        logger.error(`Invalid mode in configuration: ${mode}. Must be "buy", "sell", or "balance"`);
        return;
      }
      
      if (!tokenAddress || tokenAddress === "0x0000000000000000000000000000000000000000") {
        logger.error("Please configure a valid token address in config.json");
        return;
      }
      
      // Check if we should auto-start
      if (!configData.autoStart) {
        logger.info("Auto-start is disabled in config.json");
        logger.info(`Configuration: ${mode} ${tokenAddress} ${amount || "all"}`);
        logger.info("Set autoStart: true in config.json to run automatically");
        return;
      }
    }
    
    // Validate token address
    if (!ethers.utils.isAddress(tokenAddress)) {
      logger.error(`Invalid token address: ${tokenAddress}`);
      return;
    }
    
    // Initialize trader
    const tokenTrader = new TokenTrader();
    const initialized = await tokenTrader.initialize();
    
    if (!initialized) {
      logger.error("Could not initialize wallets. Please check your keys.txt file");
      return;
    }
    
    // Get wallet percentage if available
    const walletPercentage = configData?.tradingConfig?.walletPercentage || 100;
    
    // Execute the requested operation
    if (mode === 'buy') {
      await tokenTrader.buyToken(tokenAddress, amount, walletPercentage);
    } else if (mode === 'sell') {
      await tokenTrader.sellToken(tokenAddress, amount, walletPercentage);
    } else if (mode === 'balance') {
      await tokenTrader.getTokenBalances(tokenAddress);
    }
    
  } catch (err) {
    logger.fatal(`Fatal error: ${err.message}`);
    process.exit(1);
  }
}

main();
