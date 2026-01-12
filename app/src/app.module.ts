import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RedisModule } from './redis/redis.module';
import { RedisService } from './redis/redis.service';
import { WalletAuthService } from './auth/wallet-auth.service';
import { SolanaEventProcessor } from './workers/solana-event-processor.service';
import { SubscriptionGuard } from './guards/subscription.guard';
import { WalletSignatureGuard } from './guards/wallet-signature.guard';
import { SubscriptionController } from './subscription.controller';
import { AuthController } from './auth.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    RedisModule,
  ],
  controllers: [SubscriptionController, AuthController],
  providers: [
    RedisService,
    WalletAuthService,
    SolanaEventProcessor,
    SubscriptionGuard,
    WalletSignatureGuard,
  ],
})
export class AppModule {}
