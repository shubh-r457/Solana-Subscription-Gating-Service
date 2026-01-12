import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Connection, PublicKey } from '@solana/web3.js';
import { AnchorProvider, Program, BN, Wallet } from '@coral-xyz/anchor';
import { RedisService } from '../redis/redis.service';
import type { SubscriptionGating } from '../../../target/types/subscription_gating';

// Import your IDL
import IDL from '../../../target/idl/subscription_gating.json';

@Injectable()
export class SolanaEventProcessor implements OnModuleInit {
  private readonly logger = new Logger(SolanaEventProcessor.name);
  private connection: Connection;
  private program: Program<SubscriptionGating>;
  private programId: PublicKey;

  constructor(
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {
    const rpcUrl = this.configService.get('SOLANA_RPC_URL', 'https://api.devnet.solana.com');
    this.connection = new Connection(rpcUrl, 'confirmed');
    
    this.programId = new PublicKey(
      this.configService.get('PROGRAM_ID', 'Fg6PaFpoGXkYsidMpWTK6W2BeZ7FEfcYkg476zPFsLnS')
    );
  }

  async onModuleInit() {
    this.logger.log('Initializing Solana Event Processor...');
    await this.startEventListener();
  }

  /**
   * Start listening to program events
   */
  private async startEventListener() {
    try {
      // Create a read-only wallet for the program
      const dummyWallet = {
        publicKey: PublicKey.default,
        signTransaction: async (tx: any) => tx,
        signAllTransactions: async (txs: any[]) => txs,
      };

      const provider = new AnchorProvider(
        this.connection,
        dummyWallet as any,
        { commitment: 'confirmed' }
      );

      this.program = new Program<SubscriptionGating>(IDL as any, provider);

      this.logger.log(`Listening to program events for ${this.programId.toString()}`);

      // Listen to SubscriptionCreated events
      this.program.addEventListener('subscriptionCreated', async (event, slot) => {
        this.logger.log(`SubscriptionCreated event detected at slot ${slot}`);
        await this.handleSubscriptionCreated(event);
      });

      // Listen to SubscriptionRenewed events
      this.program.addEventListener('subscriptionRenewed', async (event, slot) => {
        this.logger.log(`SubscriptionRenewed event detected at slot ${slot}`);
        await this.handleSubscriptionRenewed(event);
      });

      // Listen to SubscriptionCancelled events
      this.program.addEventListener('subscriptionCancelled', async (event, slot) => {
        this.logger.log(`SubscriptionCancelled event detected at slot ${slot}`);
        await this.handleSubscriptionCancelled(event);
      });

      // Listen to SubscriptionTierUpgraded events
      this.program.addEventListener('subscriptionTierUpgraded', async (event, slot) => {
        this.logger.log(`SubscriptionTierUpgraded event detected at slot ${slot}`);
        await this.handleTierUpgraded(event);
      });

      this.logger.log('Event listeners registered successfully');
    } catch (error) {
      this.logger.error('Failed to start event listener:', error);
    }
  }

  /**
   * Handle SubscriptionCreated event
   */
  private async handleSubscriptionCreated(event: any) {
    try {
      const walletAddress = event.authority.toString();
      
      await this.redisService.setSubscription(walletAddress, {
        authority: walletAddress,
        tier: event.tier,
        startTime: event.startTime.toNumber(),
        expiryTime: event.expiryTime.toNumber(),
        isActive: true,
      });

      this.logger.log(`Subscription created for ${walletAddress}, tier: ${event.tier}`);
    } catch (error) {
      this.logger.error('Error handling SubscriptionCreated event:', error);
    }
  }

  /**
   * Handle SubscriptionRenewed event
   */
  private async handleSubscriptionRenewed(event: any) {
    try {
      const walletAddress = event.authority.toString();
      const subscription = await this.redisService.getSubscription(walletAddress);

      if (subscription) {
        subscription.expiryTime = event.newExpiryTime.toNumber();
        subscription.isActive = true;
        
        await this.redisService.setSubscription(walletAddress, subscription);
        
        this.logger.log(
          `Subscription renewed for ${walletAddress}, new expiry: ${new Date(event.newExpiryTime.toNumber() * 1000).toISOString()}`
        );
      } else {
        this.logger.warn(`Subscription not found for renewal: ${walletAddress}`);
      }
    } catch (error) {
      this.logger.error('Error handling SubscriptionRenewed event:', error);
    }
  }

  /**
   * Handle SubscriptionCancelled event
   */
  private async handleSubscriptionCancelled(event: any) {
    try {
      const walletAddress = event.authority.toString();
      
      await this.redisService.deactivateSubscription(walletAddress);
      
      this.logger.log(`Subscription cancelled for ${walletAddress}`);
    } catch (error) {
      this.logger.error('Error handling SubscriptionCancelled event:', error);
    }
  }

  /**
   * Handle SubscriptionTierUpgraded event
   */
  private async handleTierUpgraded(event: any) {
    try {
      const walletAddress = event.authority.toString();
      
      await this.redisService.updateSubscriptionTier(walletAddress, event.newTier);
      
      this.logger.log(
        `Subscription tier upgraded for ${walletAddress}: ${event.oldTier} -> ${event.newTier}`
      );
    } catch (error) {
      this.logger.error('Error handling SubscriptionTierUpgraded event:', error);
    }
  }

  /**
   * Manual sync: Fetch subscription account and sync to Redis
   */
  async syncSubscription(walletAddress: string): Promise<void> {
    try {
      const walletPubkey = new PublicKey(walletAddress);
      
      // Derive PDA
      const [subscriptionPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from('subscription'), walletPubkey.toBuffer()],
        this.programId
      );

      // Fetch account
      const subscriptionAccount = await this.program.account.subscription.fetch(
        subscriptionPDA
      );

      if (subscriptionAccount) {
        await this.redisService.setSubscription(walletAddress, {
          authority: (subscriptionAccount as any).authority.toString(),
          tier: (subscriptionAccount as any).tier,
          startTime: (subscriptionAccount as any).startTime.toNumber(),
          expiryTime: (subscriptionAccount as any).expiryTime.toNumber(),
          isActive: (subscriptionAccount as any).isActive,
        });

        this.logger.log(`Manually synced subscription for ${walletAddress}`);
      }
    } catch (error) {
      this.logger.error(`Error syncing subscription for ${walletAddress}:`, error);
      throw error;
    }
  }
}
