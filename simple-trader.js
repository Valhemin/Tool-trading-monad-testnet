const { ethers } = require("ethers");
const config = require("./modules/config");
const logger = require("./modules/logger");
const TokenTrader = require("./modules/token-trader");

async function displayHelp() {
  console.log(`
  Nextgen Simple Token Trader

  Usage: 
    node simple-trader.js [command] [token-address] [amount]

  Commands:
    buy  [token-address] [amount]  - Buy specific token with all wallets
    sell [token-address] [amount]  - Sell specific amount of token (optional, sells all if not specified)
    
  Examples:
    node simple-trader.js buy 0x1234...5678 0.5    - Buy 0.5 MON of the specified token with all wallets
    node simple-trader.js sell 0x1234...5678       - Sell entire balance of the specified token
    node simple-trader.js sell 0x1234...5678 10    - Sell 10 specific tokens
  `);
}

async function main() {
  try {
    const args = process.argv.slice(2);
    
    // Create a simulated config for the banner
    if (args.length >= 2 && (args[0] === 'buy' || args[0] === 'sell')) {
      const simConfig = {
        operationMode: args[0],
        tokenAddress: args[1],
        tradingConfig: {
          buyAmount: args[0] === 'buy' ? (args[2] || "0.5") : undefined,
          sellAmount: args[0] === 'sell' ? (args[2] || "entire balance") : undefined,
          walletPercentage: 100
        }
      };
      
      logger.showBanner("Nextgen Simple Token Trader", config, { configData: simConfig });
    } else {
      logger.showBanner("Nextgen Simple Token Trader", config);
      await displayHelp();
      return;
    }
    
    if (args.length < 2 || (args[0] !== 'buy' && args[0] !== 'sell')) {
      await displayHelp();
      return;
    }
    
    const action = args[0];
    const tokenAddress = args[1];
    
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
    
    if (action === 'buy') {
      const amount = args[2] || "0.5";  // Default amount if not specified
      await tokenTrader.buyToken(tokenAddress, amount);
      
    } else if (action === 'sell') {
      const amount = args[2] || null;  // If null, will sell entire balance
      await tokenTrader.sellToken(tokenAddress, amount);
    }
    
  } catch (err) {
    logger.fatal(`Fatal error: ${err.message}`);
    process.exit(1);
  }
}

main();
