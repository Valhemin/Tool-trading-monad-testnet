const fs = require("fs");
const { ethers } = require("ethers");
const config = require("./modules/config");
const logger = require("./modules/logger");
const TokenTrader = require("./modules/token-trader");

// Path to the configuration file
const CONFIG_FILE = "./config.json";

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

function getRandomAmount(min, max, isPercentage = false) {
  // Check if values are percentages
  let minValue, maxValue;
  if (isPercentage) {
    // Remove % and parse
    minValue = parseFloat(min.replace('%', ''));
    maxValue = parseFloat(max.replace('%', ''));
    
    // Generate random percentage
    const randomValue = minValue + Math.random() * (maxValue - minValue);
    // Add % sign back
    return randomValue.toFixed(2) + '%';
  } else {
    // Regular number handling
    minValue = parseFloat(min);
    maxValue = parseFloat(max);
    // Generate random value
    const randomValue = minValue + Math.random() * (maxValue - minValue);
    return randomValue.toFixed(4);
  }
}

function getRandomDelay(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Select a random subset of wallets based on percentage
function selectWallets(wallets, percentage) {
  if (percentage >= 100) return wallets;
  
  // Calculate how many wallets to select
  const walletCount = Math.max(1, Math.floor(wallets.length * percentage / 100));
  
  // Shuffle and select
  const shuffled = [...wallets].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, walletCount);
}

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Update the executeSingleBuy function to use token amounts
async function executeSingleBuy(tokenTrader, tokenAddress, configData) {
  const tradingConfig = configData.tradingConfig;
  const timingConfig = configData.timingConfig;
  
  let amount = tradingConfig.buyAmount;
  
  if (tradingConfig.useRandomAmount) {
    // Check if min/max are percentages
    const isPercentage = typeof tradingConfig.minAmount === 'string' && 
                         tradingConfig.minAmount.includes('%') &&
                         typeof tradingConfig.maxAmount === 'string' && 
                         tradingConfig.maxAmount.includes('%');
                         
    amount = getRandomAmount(tradingConfig.minAmount, tradingConfig.maxAmount, isPercentage);
    logger.info(`Using random buy amount: ${amount} ${isPercentage ? '' : 'tokens'}`);
  }
  
  // Pass the wallet percentage to the buyToken method
  await tokenTrader.buyToken(tokenAddress, amount, tradingConfig.walletPercentage || 100);
  
  // Apply delay between operations
  let delay = timingConfig.delayBetweenOperations;
  if (timingConfig.randomizeDelay) {
    delay = getRandomDelay(timingConfig.minDelay, timingConfig.maxDelay);
  }
  logger.info(`Waiting ${delay/1000} seconds before next operation...`);
  await sleep(delay);
}

// Update the executeSingleSell function to use wallet percentage
async function executeSingleSell(tokenTrader, tokenAddress, configData) {
  const tradingConfig = configData.tradingConfig;
  const timingConfig = configData.timingConfig;
  
  let amount = tradingConfig.sellEntireBalance ? null : tradingConfig.sellAmount;
  
  if (!tradingConfig.sellEntireBalance && tradingConfig.useRandomAmount) {
    // Check if min/max are percentages
    const isPercentage = typeof tradingConfig.minAmount === 'string' && 
                         tradingConfig.minAmount.includes('%') &&
                         typeof tradingConfig.maxAmount === 'string' && 
                         tradingConfig.maxAmount.includes('%');
                         
    amount = getRandomAmount(tradingConfig.minAmount, tradingConfig.maxAmount, isPercentage);
    logger.info(`Using random sell amount: ${amount} ${isPercentage ? '' : 'tokens'}`);
  }
  
  // Pass the wallet percentage to the sellToken method
  await tokenTrader.sellToken(tokenAddress, amount, tradingConfig.walletPercentage || 100);
  
  // Apply delay between operations
  let delay = timingConfig.delayBetweenOperations;
  if (timingConfig.randomizeDelay) {
    delay = getRandomDelay(timingConfig.minDelay, timingConfig.maxDelay);
  }
  logger.info(`Waiting ${delay/1000} seconds before next operation...`);
  await sleep(delay);
}

const MAX_CONSECUTIVE_ERRORS = 5;

async function runContinuousTrading(tokenTrader, configData) {
  const operationMode = configData.operationMode;
  const tokenAddress = configData.tokenAddress;
  
  if (!tokenAddress || !ethers.utils.isAddress(tokenAddress)) {
    logger.error("Invalid token address in configuration");
    return;
  }
  
  logger.info(`Starting continuous ${operationMode} trading for token ${tokenAddress}`);
  logger.info("Press Ctrl+C to stop the trading loop");
  
  // Keep track of whether we're in a buy phase for buy-sell-cycle
  let buyPhase = true;
  let consecutiveErrors = 0;
  
  // For buy-sell-cycle, keep track of purchased tokens to adjust sell quantity
  let lastPurchasedAmount = null;
  
  try {
    while (true) {
      logger.info(`----------- New Trading Cycle -----------`);
      
      try {
        if (operationMode === "buy" || (operationMode === "buy-sell-cycle" && buyPhase)) {
          logger.info("Executing BUY operation");
          
          // In buy-sell-cycle mode, use settings from config
          const result = await executeSingleBuy(tokenTrader, tokenAddress, configData);
          
          // If we're in cycle mode, flip to sell phase and store bought amount for next sell operation
          if (operationMode === "buy-sell-cycle") {
            buyPhase = false;
            
            // For cycle mode, we'll automatically sell entire balance in the next phase
            // This is better than trying to sell the same amount we bought since actual received tokens can vary
            if (configData.tradingConfig && !configData.tradingConfig.sellEntireBalance) {
              logger.info("For buy-sell-cycle, setting sellEntireBalance to true for best results");
              configData.tradingConfig.sellEntireBalance = true;
            }
          }
          
          // Reset error counter on success
          consecutiveErrors = 0;
        }
        
        if (operationMode === "sell" || (operationMode === "buy-sell-cycle" && !buyPhase)) {
          logger.info("Executing SELL operation");
          await executeSingleSell(tokenTrader, tokenAddress, configData);
          
          // If we're in cycle mode, flip to buy phase
          if (operationMode === "buy-sell-cycle") {
            buyPhase = true;
          }
          
          // Reset error counter on success
          consecutiveErrors = 0;
        }
      } catch (operationError) {
        logger.error(`Error in trading cycle: ${operationError.message}`);
        consecutiveErrors++;
        
        if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
          logger.fatal(`Too many consecutive errors (${MAX_CONSECUTIVE_ERRORS}). Stopping trading.`);
          break;
        }
        
        // Wait before trying again
        logger.info(`Waiting 30 seconds before next attempt...`);
        await sleep(30000);
      }
    }
  } catch (err) {
    logger.fatal(`Trading loop interrupted: ${err.message}`);
  }
}

async function main() {
  try {
    // Load configuration first
    const configData = loadConfiguration();
    
    // Pass it to the banner
    logger.showBanner("Nextgen Advanced Token Trader", config, { configData });
    
    if (!configData) {
      logger.info("No configuration found. Creating default config.json");
      const defaultConfig = { 
        "operationMode": "buy-sell-cycle",
        "tokenAddress": "0x0000000000000000000000000000000000000000",
        "tradingConfig": {
          "buyAmount": "10",  // Changed to indicate token amount instead of MON
          "sellAmount": "10", 
          "useRandomAmount": true,
          "minAmount": "5",   // Changed to be more consistent with token amounts
          "maxAmount": "15",
          "sellEntireBalance": false,
          "walletPercentage": 100,
          "monPerToken": 0.1  // Add default conversion rate
        },
        "timingConfig": {
          "delayBetweenWallets": 500,
          "delayBetweenOperations": 10000,
          "randomizeDelay": true,
          "minDelay": 5000,
          "maxDelay": 20000
        },
        "autoStart": false
      };
      saveConfiguration(defaultConfig);
      logger.info("Please edit config.json with your desired settings");
      return;
    }
    
    // Check operation mode
    const operationMode = configData.operationMode || "buy";
    if (!["buy", "sell", "buy-sell-cycle"].includes(operationMode)) {
      logger.error(`Invalid operation mode: ${operationMode}. Must be "buy", "sell", or "buy-sell-cycle"`);
      return;
    }
    
    // Check if we should auto-start
    if (!configData.autoStart) {
      logger.info("Auto-start is disabled in config.json");
      logger.info(`Configuration: Operation mode=${operationMode}, Token=${configData.tokenAddress}`);
      logger.info("Set autoStart: true in config.json to run automatically");
      return;
    }
    
    // Initialize token trader
    const tokenTrader = new TokenTrader();
    const initialized = await tokenTrader.initialize();
    
    if (!initialized) {
      logger.error("Could not initialize wallets. Please check your keys.txt file");
      return;
    }
    
    // Start continuous trading loop
    await runContinuousTrading(tokenTrader, configData);
    
  } catch (err) {
    logger.fatal(`Fatal error: ${err.message}`);
    process.exit(1);
  }
}

// Add signal handler for graceful shutdown
process.on('SIGINT', function() {
  logger.info("\nTrading loop stopped by user. Exiting...");
  process.exit(0);
});

main();
