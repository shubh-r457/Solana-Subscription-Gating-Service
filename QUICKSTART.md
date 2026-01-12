# Quick Start Guide

## Prerequisites Checklist

- [ ] Node.js v16+ installed
- [ ] Redis server running
- [ ] Solana CLI installed (optional, for deployment)
- [ ] Anchor CLI installed (optional, for building contracts)

## 🚀 Quick Setup (5 minutes)

### 1. Install Dependencies (Already Done ✅)

```bash
npm install
```

### 2. Configure Environment

```bash
# Copy the example env file
cp .env.example .env

# Edit .env with your settings (or use defaults for local development)
```

### 3. Start Redis

```powershell
# Windows (if Redis is installed)
redis-server

# Or use Docker
docker run -d -p 6379:6379 redis:latest
```

### 4. Start the Backend

```bash
# Development mode with hot reload
npm run start:dev
```

The server will start at `http://localhost:3000/api`

## 📝 Testing the Setup

### 1. Check Health Endpoint

```bash
# Using curl (PowerShell)
curl http://localhost:3000/api/auth/challenge?wallet=YourWalletAddressHere

# Using PowerShell's Invoke-WebRequest
Invoke-WebRequest -Uri "http://localhost:3000/api/auth/challenge?wallet=YourWalletAddressHere"
```

### 2. Test Subscription Status (Public Route)

```bash
curl -X POST http://localhost:3000/api/subscription/status `
  -H "Content-Type: application/json" `
  -d '{"walletAddress": "YourWalletAddressHere"}'
```

## 🧪 Running Tests

### Smart Contract Tests

```bash
# Make sure you have Anchor installed
anchor test
```

Expected output:
- ✅ Creates subscription
- ✅ Renews subscription
- ✅ Handles expiry
- ✅ Upgrades tiers
- ✅ Emits events

## 🔧 Troubleshooting

### Redis Connection Issues

If you see Redis connection errors:

```bash
# Check if Redis is running
redis-cli ping
# Should return: PONG

# Check Redis config in .env
REDIS_HOST=localhost
REDIS_PORT=6379
```

### Port Already in Use

If port 3000 is already in use:

```bash
# Change PORT in .env
PORT=3001
```

### Missing Dependencies

```bash
# Reinstall all dependencies
rm -rf node_modules
npm install
```

## 📚 Next Steps

1. **Deploy Smart Contract**
   - Build: `anchor build`
   - Deploy: `anchor deploy`
   - Update PROGRAM_ID in `.env`

2. **Create a Subscription (on-chain)**
   - Use Solana Playground or create a frontend
   - Call `initialize_subscription` instruction

3. **Test the Full Flow**
   - Create subscription on-chain
   - Event processor syncs to Redis
   - Test protected endpoints with wallet address

4. **Build Your Frontend**
   - Use the API endpoints
   - Implement wallet connection
   - Add subscription UI

## 🎯 Key Files to Know

| File | Purpose |
|------|---------|
| [programs/subscription-gating/src/lib.rs](programs/subscription-gating/src/lib.rs) | Anchor smart contract |
| [app/src/main.ts](app/src/main.ts) | NestJS entry point |
| [app/src/guards/subscription.guard.ts](app/src/guards/subscription.guard.ts) | Subscription gating logic |
| [app/src/auth/wallet-auth.service.ts](app/src/auth/wallet-auth.service.ts) | Wallet signature verification |
| [app/src/workers/solana-event-processor.service.ts](app/src/workers/solana-event-processor.service.ts) | Event syncing |
| [tests/subscription-gating.ts](tests/subscription-gating.ts) | Smart contract tests |

## 🚀 Production Deployment

### Backend (NestJS)

```bash
# Build
npm run build

# Start production server
npm run start:prod
```

### Smart Contract

```bash
# Build for mainnet
anchor build --verifiable

# Deploy to mainnet (be careful!)
anchor deploy --provider.cluster mainnet
```

## 📞 Need Help?

- Check [README.md](README.md) for detailed documentation
- Review the test files for usage examples
- Check API endpoints in controllers

---

**Happy Building! 🎉**
