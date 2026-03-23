const chalk = require("chalk");

class Logger {
  static info(message) {
    console.log(chalk.blue(`[INFO] `) + message);
  }

  static success(message) {
    const timestamp = new Date().toLocaleTimeString();
    console.log(chalk.green(`[SUCCESS] `) + message);
  }

  static warn(message) {
    const timestamp = new Date().toLocaleTimeString();
    console.log(chalk.yellow(`[WARNING] `) + message);
  }

  static error(message) {
    const timestamp = new Date().toLocaleTimeString();
    console.log(chalk.red(`[ERROR] `) + message);
  }

  static fatal(message) {
    const timestamp = new Date().toLocaleTimeString();
    console.log(chalk.bgRed.white(`[FATAL] `) + chalk.red(message));
  }

  static debug(message) {
    if (process.env.DEBUG === "true") {
      const timestamp = new Date().toLocaleTimeString();
      console.log(chalk.gray(`[DEBUG] `) + message);
    }
  }

  static showBanner(title, config, options = {}) {
    const configData = options.configData || {};
    const line = chalk.cyan("=".repeat(60));
    console.log(line);
    console.log(chalk.cyan.bold(`${" ".repeat(20)}${title}${" ".repeat(20)}`));
    console.log(line);

    // Display RPC and Chain information
    console.log(chalk.cyan(`• Network: `) + `Monad Testnet`);
    console.log(chalk.cyan(`• RPC URL: `) + `${config.chain.RPC_URL}`);

    // Display wallet count if available
    if (options.walletCount) {
      console.log(chalk.cyan(`• Wallets: `) + `${options.walletCount} loaded`);
    }

    // For trader.js - normal trading mode
    const operationMode = configData.operationMode;
    if (operationMode) {
      console.log(chalk.cyan(`• Mode: `) + `${operationMode.toUpperCase()}`);
      
      if (configData.tokenAddress) {
        console.log(chalk.cyan(`• Token: `) + `${configData.tokenAddress}`);
      }
      
      const tradingConfig = configData.tradingConfig;
      if (tradingConfig) {
        if (operationMode === 'buy' && tradingConfig.buyAmount) {
          console.log(chalk.cyan(`• Buy Target: `) + `~${tradingConfig.buyAmount} tokens`);
        } else if (operationMode === 'sell') {
          if (tradingConfig.sellEntireBalance) {
            console.log(chalk.cyan(`• Sell Amount: `) + `ENTIRE BALANCE`);
          } else if (tradingConfig.sellAmount) {
            console.log(chalk.cyan(`• Sell Amount: `) + `${tradingConfig.sellAmount} tokens`);
          }
        }
        
        if (tradingConfig.useRandomAmount) {
          console.log(chalk.cyan(`• Random Amount: `) + `${tradingConfig.minAmount} - ${tradingConfig.maxAmount}`);
        }
        
        if (tradingConfig.walletPercentage && tradingConfig.walletPercentage < 100) {
          console.log(chalk.cyan(`• Wallet Usage: `) + `${tradingConfig.walletPercentage}% of wallets`);
        }
      }
      
      // For continuous trading mode
      if (operationMode === 'buy-sell-cycle') {
        console.log(chalk.cyan(`• Operation: `) + `Continuous Buy-Sell Cycle`);
      }
      
      const timingConfig = configData.timingConfig;
      if (timingConfig) {
        if (timingConfig.delayBetweenOperations) {
          console.log(chalk.cyan(`• Operation Delay: `) + `${timingConfig.delayBetweenOperations/1000}s`);
        }
        
        if (timingConfig.randomizeDelay) {
          console.log(chalk.cyan(`• Random Delay: `) + `${timingConfig.minDelay/1000}s - ${timingConfig.maxDelay/1000}s`);
        }
      }
    }
    
    // Display gas settings
    console.log(chalk.cyan(`• Gas Limit: `) + `${config.gas.BUY_GAS_LIMIT_MIN}-${config.gas.BUY_GAS_LIMIT_MAX} (buy), ${config.gas.SELL_GAS_LIMIT} (sell)`);
    console.log(chalk.cyan(`• Fee Percent: `) + `${config.DEFAULT_FEE_PERCENT}%`);

    console.log(line);
    console.log(chalk.cyan.bold("Press Ctrl+C to stop the program at any time"));
    console.log(line);
  }
  
  static logTransaction(type, hash, chainExplorer) {
    console.log(
      chalk.blue(`[TRANSACTION] `) +
      chalk.white(`${type}: `) + 
      chalk.cyan(`${chainExplorer}${hash}`)
    );
  }
  
  static logWallet(address, balance, symbol = "MON") {
    console.log(
      chalk.magenta(`[WALLET] `) +
      chalk.white(`${address}: `) +
      chalk.yellow(`${balance} ${symbol}`)
    );
  }
  
  static logDivider() {
    console.log(chalk.cyan("-".repeat(60)));
  }
}

module.exports = Logger;
