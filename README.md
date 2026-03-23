# Nextgen Token Trader

A powerful, flexible trading tool for interacting with the Monad blockchain. This tool allows you to buy and sell tokens, with support for multiple wallets, batch processing, and various trading strategies.

## Features

- ✅ Buy tokens using exact token amounts or percentage of MON balance
- ✅ Sell tokens using exact token amounts or percentage of token balance
- ✅ Check token balances across all wallets
- ✅ Support for multiple wallets with batch processing
- ✅ Advanced trading features (continuous buy-sell cycles)
- ✅ Configurable timings and random delays
- ✅ Detailed transaction logging

## Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

2. Configure your private keys by editing the `keys.txt` file:

   ```
   # Each line contains a private key without 0x prefix
   YOUR_PRIVATE_KEY_1
   YOUR_PRIVATE_KEY_2
   YOUR_PRIVATE_KEY_3
   ```

## Quick Start

### Command Line Usage

```bash
# Check token balances across all wallets
node trader.js balance 0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB

# Buy tokens with a specific amount
node trader.js buy 0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB 10

# Buy tokens using a percentage of MON balance
node trader.js buy 0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB 5%

# Sell specific token amount
node trader.js sell 0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB 10

# Sell percentage of token balance
node trader.js sell 0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB 25%

# Sell entire token balance
node trader.js sell 0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB
```

### Configuration File Usage

Edit `config.json` and run the tool without arguments:

```bash
node trader.js
```

Example configurations:

#### Check Token Balances
```json
{
  "operationMode": "balance",
  "tokenAddress": "0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB",
  "autoStart": true
}
```

#### Buy Tokens (Fixed Amount)
```json
{
  "operationMode": "buy",
  "tokenAddress": "0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB",
  "tradingConfig": {
    "buyAmount": "10",
    "walletPercentage": 100
  },
  "autoStart": true
}
```

#### Buy Tokens (Percentage of MON Balance)
```json
{
  "operationMode": "buy",
  "tokenAddress": "0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB",
  "tradingConfig": {
    "buyAmount": "5%",
    "walletPercentage": 100
  },
  "autoStart": true
}
```

#### Sell Tokens (Fixed Amount)
```json
{
  "operationMode": "sell",
  "tokenAddress": "0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB",
  "tradingConfig": {
    "sellAmount": "10",
    "walletPercentage": 100
  },
  "autoStart": true
}
```

#### Sell Tokens (Percentage of Token Balance)
```json
{
  "operationMode": "sell",
  "tokenAddress": "0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB",
  "tradingConfig": {
    "sellAmount": "25%",
    "walletPercentage": 100
  },
  "autoStart": true
}
```

#### Sell Entire Token Balance
```json
{
  "operationMode": "sell",
  "tokenAddress": "0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB",
  "tradingConfig": {
    "sellEntireBalance": true
  },
  "autoStart": true
}
```

## Available Trading Tools

The project includes several trading tools, each designed for specific use cases:

### 1. trader.js - Basic Trading Tool
```bash
node trader.js [command] [token-address] [amount]
```
- **Purpose**: Simple one-time buy/sell operations and token balance checking
- **Features**: 
  - Command-line interface for quick operations
  - Config file support for saved settings
  - Support for exact amounts and percentages
  - Token balance querying

### 2. advanced-trader.js - Continuous Trading
```bash
node advanced-trader.js
```
- **Purpose**: Automated trading with cycles and continuous operations
- **Features**:
  - Buy-sell cycles (buy tokens, then sell them, repeat)
  - Continuous buying or selling
  - Random amounts and delays
  - More sophisticated batch processing

### 3. simple-trader.js - Minimalist Trading
```bash
node simple-trader.js [token-address] [amount]
```
- **Purpose**: Streamlined trading with minimal configuration
- **Features**:
  - Simplified interface for basic operations
  - Fewer options but easier to use
  - Good for beginners or quick trades

### 4. main.js - Application Entry Point
```bash
node main.js
```
- **Purpose**: Main application launcher with interactive mode
- **Features**:
  - Interactive command menu
  - Launches other tools based on user selection
  - Help and documentation access

## When to Use Each Tool

- Use **trader.js** for most day-to-day trading and balance checking
- Use **advanced-trader.js** when you need continuous trading or buy-sell cycles
- Use **simple-trader.js** when you want the most streamlined experience
- Use **main.js** when you prefer an interactive menu to select options

## Advanced Trading (advanced-trader.js)

For continuous or cycling trading operations:

```bash
# Start continuous trading based on config.json settings
node advanced-trader.js
```

## Detailed Configuration Guide

### Operation Modes
- **buy**: Purchase tokens
- **sell**: Sell tokens
- **balance**: Check token balances
- **buy-sell-cycle**: (Advanced Trader Only) Alternate between buying and selling

### Amount Formats
- **Fixed Amount**: `"10"` - Exact number of tokens
- **Percentage (for buy)**: `"10%"` - Use 10% of each wallet's MON balance
- **Percentage (for sell)**: `"25%"` - Sell 25% of each wallet's token balance
- **Entire Balance (for sell)**: Set `"sellEntireBalance": true`

### Wallet Selection
- **walletPercentage**: Controls what percentage of available wallets to use
  - `100`: Use all wallets (default)
  - `50`: Use 50% of wallets (randomly selected)
  - `25`: Use 25% of wallets (randomly selected)

### Batch Processing
- **walletBatchSize**: How many wallets to process in parallel (default: 5)

### Random Amounts
- **useRandomAmount**: Enable random amounts between min and max
- **minAmount**: Minimum random amount (can be fixed amount or percentage like "5%")
- **maxAmount**: Maximum random amount (can be fixed amount or percentage like "10%")

> **Note**: When using percentages for min/max values, they must both be percentages. When 
> used for buying, they represent percentages of wallet MON balance. When used for selling,
> they represent percentages of token balance.

### Timing Controls
- **delayBetweenWallets**: Milliseconds to wait between wallet transactions
- **randomizeDelay**: Use random delays between min and max
- **minDelay**: Minimum delay (if randomizing)
- **maxDelay**: Maximum delay (if randomizing)

### Advanced Configurations

- **monPerToken**: Legacy parameter used as a price estimation fallback if real-time price fetching fails.
  - The actual token price is now fetched from the exchange API automatically.

## Full Configuration Reference

```json
{
  "operationMode": "buy", 
  "tokenAddress": "0x7ABa65aCD1BAa0fA61001bd75D3572D658d522DB",
  "tradingConfig": {
    "buyAmount": "10",        // Fixed amount OR "10%" for percentage
    "sellAmount": "25%",      // Fixed amount OR "25%" for percentage
    "useRandomAmount": false, // Generate random amounts
    "minAmount": "0.01",      // Minimum random amount
    "maxAmount": "0.1",       // Maximum random amount
    "sellEntireBalance": false, // Sell entire token balance
    "walletPercentage": 100,  // Percentage of wallets to use
    "monPerToken": 0.1,       // Used for price estimation
    "restrictTokenAmount": true // Restrict to requested token amount
  },
  "timingConfig": {
    "delayBetweenWallets": 500,  // Delay between wallet transactions
    "delayBetweenOperations": 10000, // Delay between operations
    "randomizeDelay": true,      // Use random delays
    "minDelay": 5000,            // Minimum random delay
    "maxDelay": 20000,           // Maximum random delay
    "walletBatchSize": 5         // Wallets to process in parallel
  },
  "autoStart": true              // Auto-start the operation
}
```

## License

MIT
