# Solana Subscription & Gating Service

A complete subscription and content gating solution built on Solana blockchain with NestJS backend, Redis caching, and real-time event processing.

## 🚀 Features

- **Solana Smart Contract (Anchor Program)**
  - Subscription PDA (Program Derived Address) management
  - Multiple tier support
  - Automatic expiry handling
  - Renewal and upgrade capabilities
  - Event emission for all subscription changes

- **NestJS Backend**
  - Redis-powered high-speed subscription lookups
  - Real-time Solana event processing and syncing
  - Wallet signature verification (tweetnacl)
  - Custom Guards for subscription gating
  - RESTful API endpoints

- **Security**
  - Passwordless authentication via wallet signatures
  - On-chain verification
  - Tier-based access control
  - Request validation

## 📋 Prerequisites

- Node.js (v16 or higher)
- Rust and Anchor CLI (for smart contract development)
- Redis server
- Solana CLI tools

## 🛠️ Installation

1. **Clone the repository**
```bash
git clone <repository-url>
cd Solana-Subscription-Gating-Service
```

2. **Install dependencies**
```bash
npm install
```

3. **Copy environment variables**
```bash
cp .env.example .env
```

4. **Configure environment**
Edit `.env` file with your settings:
```env
SOLANA_RPC_URL=https://api.devnet.solana.com
PROGRAM_ID=<your-program-id>
REDIS_HOST=localhost
REDIS_PORT=6379
PORT=3000
```

5. **Start Redis**
```bash
redis-server
```

## 🏗️ Project Structure

```
├── programs/
│   └── subscription-gating/
│       ├── src/
│       │   └── lib.rs           # Anchor smart contract
│       └── Cargo.toml
├── app/
│   └── src/
│       ├── auth/                # Wallet authentication
│       ├── guards/              # NestJS guards
│       ├── redis/               # Redis integration
│       ├── workers/             # Event processors
│       ├── app.module.ts
│       └── main.ts
├── tests/
│   └── subscription-gating.ts   # Anchor tests
├── Anchor.toml
├── package.json
└── tsconfig.json
```

## 🔧 Smart Contract

### Build and Deploy

```bash
# Build the Anchor program
anchor build

# Deploy to devnet
anchor deploy

# Run tests
anchor test
```

### Program Instructions

- `initialize_subscription(tier, duration_days)` - Create new subscription
- `renew_subscription(additional_days)` - Extend subscription
- `cancel_subscription()` - Deactivate subscription
- `upgrade_tier(new_tier)` - Upgrade subscription tier
- `verify_subscription()` - Check if subscription is valid

### Subscription Tiers

- Tier 1: Basic access
- Tier 2: Premium features
- Tier 3: Full access

## 🖥️ Backend API

### Start the Server

```bash
# Development mode
npm run start:dev

# Production mode
npm run build
npm run start:prod
```

### API Endpoints

#### Authentication

**Get Challenge Message**
```http
GET /api/auth/challenge?wallet=<wallet-address>
```

**Verify Signature**
```http
POST /api/auth/verify
Content-Type: application/json

{
  "walletAddress": "...",
  "signature": "...",
  "message": "..."
}
```

#### Subscription Management

**Check Subscription Status**
```http
GET /api/subscription/status
Content-Type: application/json

{
  "walletAddress": "..."
}
```

**Sync Subscription from Chain**
```http
POST /api/subscription/sync
Content-Type: application/json

{
  "walletAddress": "..."
}
```

**Protected Route (Requires Active Subscription)**
```http
GET /api/subscription/protected
Headers:
  x-wallet-address: <wallet-address>
```

**Tier-Specific Routes**
```http
GET /api/subscription/tier-2-only
GET /api/subscription/tier-3-only
Headers:
  x-wallet-address: <wallet-address>
```

## 🔒 Guards Usage

### Subscription Guard

Protects routes that require an active subscription:

```typescript
@UseGuards(SubscriptionGuard)
@Get('protected')
async protectedRoute(@Request() req) {
  // Access req.subscription and req.walletAddress
}
```

### Tier-Based Protection

```typescript
@UseGuards(SubscriptionGuard)
@RequireTier(2)
@Get('premium')
async premiumRoute() {
  // Only tier 2+ subscribers
}
```

### Public Routes

```typescript
@Public()
@Get('public')
async publicRoute() {
  // No authentication required
}
```

### Wallet Signature Guard

Verify wallet signature for authentication:

```typescript
@UseGuards(WalletSignatureGuard)
@Post('authenticated')
async authenticatedRoute(@Request() req) {
  // Access req.walletAddress
}
```

## 🧪 Testing

### Run Smart Contract Tests

```bash
npm run test
```

### Test Coverage

- ✅ Subscription initialization
- ✅ Subscription renewal
- ✅ Expiry handling
- ✅ Tier upgrades
- ✅ Cancellation
- ✅ Event emissions
- ✅ Unauthorized access prevention

## 🔄 Event Processing

The Solana Event Processor automatically listens to on-chain events and syncs to Redis:

- `SubscriptionCreated` - New subscription created
- `SubscriptionRenewed` - Subscription extended
- `SubscriptionCancelled` - Subscription deactivated
- `SubscriptionTierUpgraded` - Tier changed

## 📊 Redis Schema

Subscription data is stored in Redis with the following structure:

```
Key: subscription:<wallet-address>
Fields:
  - authority: <wallet-address>
  - tier: <number>
  - startTime: <unix-timestamp>
  - expiryTime: <unix-timestamp>
  - isActive: <0|1>
TTL: Auto-expires based on expiryTime
```

## 🌐 Client Integration Example

```typescript
// 1. Connect wallet
const wallet = useWallet();

// 2. Get challenge message
const response = await fetch(
  `/api/auth/challenge?wallet=${wallet.publicKey}`
);
const { message } = await response.json();

// 3. Sign message
const signedMessage = await wallet.signMessage(
  new TextEncoder().encode(message)
);

// 4. Verify signature
const authResponse = await fetch('/api/auth/verify', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    walletAddress: wallet.publicKey.toString(),
    signature: bs58.encode(signedMessage),
    message,
  }),
});

// 5. Use token for protected routes
const { token } = await authResponse.json();

// 6. Access protected content
const content = await fetch('/api/subscription/protected', {
  headers: {
    'x-wallet-address': wallet.publicKey.toString(),
  },
});
```

## 🔐 Security Best Practices

1. **Always verify signatures** on the backend
2. **Use HTTPS** in production
3. **Set appropriate CORS** policies
4. **Rotate Redis credentials** regularly
5. **Monitor subscription events** for anomalies
6. **Implement rate limiting** on API endpoints

## 📝 Development Tasks Completed

- ✅ Anchor Program Development (Subscription PDA, renewal logic, events)
- ✅ Redis Integration (High-speed caching module)
- ✅ On-Chain Event Processor (Real-time Solana log parsing)
- ✅ Wallet Signature Verification (tweetnacl implementation)
- ✅ Subscription Gating Guard (NestJS access control)
- ✅ Smart Contract Testing (Comprehensive test suites)

## 🚧 Future Enhancements

- [ ] WebSocket support for real-time updates
- [ ] Admin dashboard
- [ ] Subscription analytics
- [ ] Multi-program support
- [ ] Automatic subscription reminders
- [ ] Payment integration (USDC/SOL)

## 📄 License

ISC

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 📧 Support

For issues and questions, please create an issue in the GitHub repository.
