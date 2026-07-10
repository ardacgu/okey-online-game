import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20260701190000_online_game_win_rewards.sql'),
  'utf8',
);

describe('online game win reward migration', () => {
  it('creates an idempotent reward ledger and wallet update trigger', () => {
    expect(migration).toContain('create table if not exists public.shop_coin_rewards');
    expect(migration).toContain('unique (source_type, source_id)');
    expect(migration).toContain('create trigger online_games_award_win_reward');
    expect(migration).toContain('coin_balance = coin_balance + v_reward_amount');
    expect(migration).toContain('on conflict (source_type, source_id) do nothing');
  });

  it('uses the simple 75/50 reward rule and excludes bots and anonymous users', () => {
    expect(migration).toContain('then 50');
    expect(migration).toContain('else 75');
    expect(migration).toContain("member.member_type = 'human'");
    expect(migration).toContain('auth_user.is_anonymous = false');
  });

  it('does not grant browser write access to rewards or wallets', () => {
    expect(migration).toContain('grant select on table public.shop_coin_rewards to authenticated;');
    expect(migration).not.toMatch(/grant (insert|update|delete).*shop_coin_rewards to authenticated/i);
    expect(migration).not.toMatch(/grant (insert|update|delete).*shop_wallets to authenticated/i);
  });
});
