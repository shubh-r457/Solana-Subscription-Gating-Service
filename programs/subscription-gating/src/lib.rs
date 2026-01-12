use anchor_lang::prelude::*;

declare_id!("Fg6PaFpoGXkYsidMpWTK6W2BeZ7FEfcYkg476zPFsLnS");

#[program]
pub mod subscription_gating {
    use super::*;

    /// Initialize a new subscription for a user
    pub fn initialize_subscription(
        ctx: Context<InitializeSubscription>,
        tier: u8,
        duration_days: u64,
    ) -> Result<()> {
        let subscription = &mut ctx.accounts.subscription;
        let clock = Clock::get()?;

        subscription.authority = ctx.accounts.authority.key();
        subscription.tier = tier;
        subscription.start_time = clock.unix_timestamp;
        subscription.expiry_time = clock.unix_timestamp + (duration_days as i64 * 86400);
        subscription.is_active = true;
        subscription.bump = ctx.bumps.subscription;

        emit!(SubscriptionCreated {
            authority: subscription.authority,
            tier: subscription.tier,
            start_time: subscription.start_time,
            expiry_time: subscription.expiry_time,
        });

        Ok(())
    }

    /// Renew an existing subscription
    pub fn renew_subscription(
        ctx: Context<RenewSubscription>,
        additional_days: u64,
    ) -> Result<()> {
        let subscription = &mut ctx.accounts.subscription;
        let clock = Clock::get()?;

        // If subscription is expired, start from current time
        // Otherwise, extend from current expiry
        if subscription.expiry_time < clock.unix_timestamp {
            subscription.expiry_time = clock.unix_timestamp + (additional_days as i64 * 86400);
        } else {
            subscription.expiry_time += additional_days as i64 * 86400;
        }

        subscription.is_active = true;

        emit!(SubscriptionRenewed {
            authority: subscription.authority,
            new_expiry_time: subscription.expiry_time,
            extended_days: additional_days,
        });

        Ok(())
    }

    /// Cancel a subscription
    pub fn cancel_subscription(ctx: Context<CancelSubscription>) -> Result<()> {
        let subscription = &mut ctx.accounts.subscription;
        
        subscription.is_active = false;

        emit!(SubscriptionCancelled {
            authority: subscription.authority,
            cancelled_at: Clock::get()?.unix_timestamp,
        });

        Ok(())
    }

    /// Upgrade subscription tier
    pub fn upgrade_tier(
        ctx: Context<UpgradeTier>,
        new_tier: u8,
    ) -> Result<()> {
        let subscription = &mut ctx.accounts.subscription;
        let old_tier = subscription.tier;
        
        require!(new_tier > old_tier, ErrorCode::InvalidTierUpgrade);
        
        subscription.tier = new_tier;

        emit!(SubscriptionTierUpgraded {
            authority: subscription.authority,
            old_tier,
            new_tier,
        });

        Ok(())
    }

    /// Check if subscription is valid (for on-chain verification)
    pub fn verify_subscription(ctx: Context<VerifySubscription>) -> Result<bool> {
        let subscription = &ctx.accounts.subscription;
        let clock = Clock::get()?;

        let is_valid = subscription.is_active && subscription.expiry_time > clock.unix_timestamp;

        Ok(is_valid)
    }
}

// ============================================================================
// Accounts Structs
// ============================================================================

#[derive(Accounts)]
pub struct InitializeSubscription<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + Subscription::INIT_SPACE,
        seeds = [b"subscription", authority.key().as_ref()],
        bump
    )]
    pub subscription: Account<'info, Subscription>,
    
    #[account(mut)]
    pub authority: Signer<'info>,
    
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RenewSubscription<'info> {
    #[account(
        mut,
        seeds = [b"subscription", authority.key().as_ref()],
        bump = subscription.bump,
        has_one = authority
    )]
    pub subscription: Account<'info, Subscription>,
    
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct CancelSubscription<'info> {
    #[account(
        mut,
        seeds = [b"subscription", authority.key().as_ref()],
        bump = subscription.bump,
        has_one = authority
    )]
    pub subscription: Account<'info, Subscription>,
    
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct UpgradeTier<'info> {
    #[account(
        mut,
        seeds = [b"subscription", authority.key().as_ref()],
        bump = subscription.bump,
        has_one = authority
    )]
    pub subscription: Account<'info, Subscription>,
    
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct VerifySubscription<'info> {
    #[account(
        seeds = [b"subscription", authority.key().as_ref()],
        bump = subscription.bump
    )]
    pub subscription: Account<'info, Subscription>,
    
    /// CHECK: This is the subscription owner's public key
    pub authority: AccountInfo<'info>,
}

// ============================================================================
// State Structs
// ============================================================================

#[account]
#[derive(InitSpace)]
pub struct Subscription {
    pub authority: Pubkey,      // 32 bytes
    pub tier: u8,                // 1 byte
    pub start_time: i64,         // 8 bytes
    pub expiry_time: i64,        // 8 bytes
    pub is_active: bool,         // 1 byte
    pub bump: u8,                // 1 byte
}

// ============================================================================
// Events
// ============================================================================

#[event]
pub struct SubscriptionCreated {
    pub authority: Pubkey,
    pub tier: u8,
    pub start_time: i64,
    pub expiry_time: i64,
}

#[event]
pub struct SubscriptionRenewed {
    pub authority: Pubkey,
    pub new_expiry_time: i64,
    pub extended_days: u64,
}

#[event]
pub struct SubscriptionCancelled {
    pub authority: Pubkey,
    pub cancelled_at: i64,
}

#[event]
pub struct SubscriptionTierUpgraded {
    pub authority: Pubkey,
    pub old_tier: u8,
    pub new_tier: u8,
}

// ============================================================================
// Errors
// ============================================================================

#[error_code]
pub enum ErrorCode {
    #[msg("Cannot upgrade to a lower or same tier")]
    InvalidTierUpgrade,
}
