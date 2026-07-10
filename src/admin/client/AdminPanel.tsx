'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';

type AdminUserSummary = Readonly<{
  userId: string;
  displayName: string;
  coinBalance: number;
  banStatus: AdminUserBanStatus;
}>;

type AdminUserBanStatus = Readonly<
  | { state: 'active' }
  | { state: 'temporary'; bannedUntil: string; reason: string }
  | { state: 'permanent'; reason: string }
>;

type AdminCoinAuditEntry = Readonly<{
  id: string;
  adminUserId: string;
  targetUserId: string;
  amountDelta: number;
  balanceBefore: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
}>;

type AdminUserBanAuditEntry = Readonly<{
  id: string;
  adminUserId: string;
  targetUserId: string;
  action: 'ban' | 'unban';
  bannedUntil: string | null;
  reason: string;
  createdAt: string;
}>;

type AdjustmentMode = 'add' | 'subtract';
type BanDuration = '1h' | '24h' | '7d' | 'permanent' | 'custom';

export function AdminPanel() {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [selectedUser, setSelectedUser] = useState<AdminUserSummary | null>(null);
  const [audit, setAudit] = useState<AdminCoinAuditEntry[]>([]);
  const [banAudit, setBanAudit] = useState<AdminUserBanAuditEntry[]>([]);
  const [amount, setAmount] = useState('50');
  const [mode, setMode] = useState<AdjustmentMode>('add');
  const [reason, setReason] = useState('');
  const [banReason, setBanReason] = useState('');
  const [unbanReason, setUnbanReason] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [banDuration, setBanDuration] = useState<BanDuration>('24h');
  const [customBannedUntil, setCustomBannedUntil] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBanSubmitting, setIsBanSubmitting] = useState(false);
  const [isDeleteSubmitting, setIsDeleteSubmitting] = useState(false);

  const signedAmount = useMemo(() => {
    const parsed = Number.parseInt(amount, 10);

    if (!Number.isInteger(parsed) || parsed <= 0) {
      return 0;
    }

    return mode === 'add' ? parsed : -parsed;
  }, [amount, mode]);

  useEffect(() => {
    const controller = new AbortController();

    queueMicrotask(() => {
      if (!controller.signal.aborted) {
        setIsLoading(true);
      }
    });
    fetch(`/api/admin/users?query=${encodeURIComponent(query)}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        const data = await response.json();

        if (!response.ok || data.ok !== true) {
          throw new Error(data.error?.message ?? 'Spieler konnten nicht geladen werden.');
        }

        setUsers(data.users);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setStatusMessage(error instanceof Error ? error.message : 'Spieler konnten nicht geladen werden.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [query]);

  useEffect(() => {
    if (!selectedUser) {
      return;
    }

    void loadCoinAudit(selectedUser.userId);
    void loadBanStatus(selectedUser.userId);
  }, [selectedUser]);

  async function loadCoinAudit(userId: string) {
    const response = await fetch(`/api/admin/coin-audit?userId=${encodeURIComponent(userId)}`, {
      cache: 'no-store',
    });
    const data = await response.json();

    if (response.ok && data.ok === true) {
      setAudit(data.audit);
    }
  }

  async function loadBanStatus(userId: string) {
    const response = await fetch(`/api/admin/users/ban-status?userId=${encodeURIComponent(userId)}`, {
      cache: 'no-store',
    });
    const data = await response.json();

    if (response.ok && data.ok === true) {
      setBanAudit(data.audit);
      setSelectedUser((currentUser) =>
        currentUser?.userId === userId ? { ...currentUser, banStatus: data.status } : currentUser,
      );
      setUsers((currentUsers) =>
        currentUsers.map((user) => (user.userId === userId ? { ...user, banStatus: data.status } : user)),
      );
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedUser || signedAmount === 0 || reason.trim().length < 3) {
      setStatusMessage('Bitte Spieler, Betrag und Grund ausfüllen.');
      return;
    }

    setIsSubmitting(true);
    setStatusMessage('');

    try {
      const response = await fetch('/api/admin/coins/adjust', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          targetUserId: selectedUser.userId,
          amountDelta: signedAmount,
          reason,
        }),
      });
      const data = await response.json();

      if (!response.ok || data.ok !== true) {
        throw new Error(data.error?.message ?? 'Coins konnten nicht angepasst werden.');
      }

      const nextBalance = data.adjustment.balanceAfter;
      const updatedUser = { ...selectedUser, coinBalance: nextBalance };

      setSelectedUser(updatedUser);
      setUsers((currentUsers) =>
        currentUsers.map((user) => (user.userId === updatedUser.userId ? updatedUser : user)),
      );
      setReason('');
      setStatusMessage(`Coin-Stand aktualisiert: ${nextBalance} Münzen.`);
      await loadCoinAudit(updatedUser.userId);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Coins konnten nicht angepasst werden.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleBanSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedUser || banReason.trim().length < 3) {
      setStatusMessage('Bitte Spieler und Sperrgrund ausfüllen.');
      return;
    }

    const banPayload = createBanPayload(selectedUser.userId, banDuration, customBannedUntil, banReason);

    if (!banPayload) {
      setStatusMessage('Bitte eine gültige zukünftige Sperrdauer wählen.');
      return;
    }

    setIsBanSubmitting(true);
    setStatusMessage('');

    try {
      const response = await fetch('/api/admin/users/ban', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(banPayload),
      });
      const data = await response.json();

      if (!response.ok || data.ok !== true) {
        throw new Error(data.error?.message ?? 'Der Spieler konnte nicht gesperrt werden.');
      }

      setBanReason('');
      setStatusMessage('Spieler wurde gesperrt.');
      await loadBanStatus(selectedUser.userId);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Der Spieler konnte nicht gesperrt werden.');
    } finally {
      setIsBanSubmitting(false);
    }
  }

  async function handleUnbanSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedUser || unbanReason.trim().length < 3) {
      setStatusMessage('Bitte Spieler und Entsperrgrund ausfüllen.');
      return;
    }

    setIsBanSubmitting(true);
    setStatusMessage('');

    try {
      const response = await fetch('/api/admin/users/unban', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          targetUserId: selectedUser.userId,
          reason: unbanReason,
        }),
      });
      const data = await response.json();

      if (!response.ok || data.ok !== true) {
        throw new Error(data.error?.message ?? 'Der Spieler konnte nicht entsperrt werden.');
      }

      setUnbanReason('');
      setStatusMessage('Spieler wurde entsperrt.');
      await loadBanStatus(selectedUser.userId);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Der Spieler konnte nicht entsperrt werden.');
    } finally {
      setIsBanSubmitting(false);
    }
  }

  async function handleDeleteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedUser || deleteReason.trim().length < 3 || deleteConfirmation.trim() !== 'LÖSCHEN') {
      setStatusMessage('Bitte Spieler, Löschgrund und Bestätigung prüfen.');
      return;
    }

    setIsDeleteSubmitting(true);
    setStatusMessage('');

    try {
      const response = await fetch('/api/admin/users/delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          targetUserId: selectedUser.userId,
          reason: deleteReason,
          confirmation: deleteConfirmation,
        }),
      });
      const data = await response.json();

      if (!response.ok || data.ok !== true) {
        throw new Error(data.error?.message ?? 'Der Spieler konnte nicht gelöscht werden.');
      }

      setDeleteReason('');
      setDeleteConfirmation('');
      setStatusMessage('Spieler wurde anonymisiert und für Online-Zugriff gelöscht.');
      setUsers((currentUsers) => currentUsers.filter((user) => user.userId !== selectedUser.userId));
      setSelectedUser(null);
      setAudit([]);
      setBanAudit([]);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Der Spieler konnte nicht gelöscht werden.');
    } finally {
      setIsDeleteSubmitting(false);
    }
  }

  return (
    <section className="okey-admin-shell" aria-labelledby="admin-title">
      <header className="okey-admin-header">
        <div>
          <p className="okey-home-kicker">Admin</p>
          <h1 id="admin-title">Coin-Verwaltung</h1>
          <p>Spieler suchen, Coins sicher anpassen und Änderungen nachvollziehen.</p>
        </div>
      </header>

      <div className="okey-admin-grid">
        <section className="okey-admin-card" aria-labelledby="admin-user-search-title">
          <h2 id="admin-user-search-title">Spieler suchen</h2>
          <label className="okey-admin-field">
            <span>Name oder User-ID</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="z. B. Ada"
            />
          </label>
          <div className="okey-admin-user-list" aria-live="polite">
            {isLoading ? <p>Spieler werden geladen …</p> : null}
            {users.map((user) => (
              <button
                key={user.userId}
                type="button"
                className="okey-admin-user-row"
                data-selected={selectedUser?.userId === user.userId}
                onClick={() => {
                  setAudit([]);
                  setBanAudit([]);
                  setSelectedUser(user);
                }}
              >
                <span>
                  <strong>{user.displayName}</strong>
                  <small>{user.userId}</small>
                  <small>{formatBanStatus(user.banStatus)}</small>
                </span>
                <b>{user.coinBalance} Münzen</b>
              </button>
            ))}
            {!isLoading && users.length === 0 ? <p>Keine Spieler gefunden.</p> : null}
          </div>
        </section>

        <section className="okey-admin-card" aria-labelledby="admin-adjust-title">
          <h2 id="admin-adjust-title">Coins anpassen</h2>
          {selectedUser ? (
            <div className="okey-admin-selected-user">
              <span>{selectedUser.displayName}</span>
              <strong>{selectedUser.coinBalance} Münzen</strong>
            </div>
          ) : (
            <p>Wähle zuerst einen Spieler aus.</p>
          )}

          <form className="okey-admin-form" onSubmit={handleSubmit}>
            <fieldset>
              <legend>Aktion</legend>
              <label>
                <input
                  checked={mode === 'add'}
                  name="adjustmentMode"
                  type="radio"
                  onChange={() => setMode('add')}
                />
                Hinzufügen
              </label>
              <label>
                <input
                  checked={mode === 'subtract'}
                  name="adjustmentMode"
                  type="radio"
                  onChange={() => setMode('subtract')}
                />
                Abziehen
              </label>
            </fieldset>
            <label className="okey-admin-field">
              <span>Betrag</span>
              <input
                min={1}
                inputMode="numeric"
                type="number"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
            <label className="okey-admin-field">
              <span>Grund / Bemerkung</span>
              <textarea
                required
                minLength={3}
                maxLength={240}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Warum wird der Coin-Stand angepasst?"
              />
            </label>
            <button className="okey-home-button" type="submit" disabled={!selectedUser || isSubmitting}>
              {isSubmitting ? 'Wird gespeichert …' : 'Coins anpassen'}
            </button>
          </form>

          {statusMessage ? <p className="okey-admin-status">{statusMessage}</p> : null}
        </section>

        <section className="okey-admin-card" aria-labelledby="admin-ban-title">
          <h2 id="admin-ban-title">Nutzer sperren</h2>
          {selectedUser ? (
            <div className="okey-admin-selected-user">
              <span>{selectedUser.displayName}</span>
              <strong>{formatBanStatus(selectedUser.banStatus)}</strong>
            </div>
          ) : (
            <p>Wähle zuerst einen Spieler aus.</p>
          )}

          <form className="okey-admin-form" onSubmit={handleBanSubmit}>
            <fieldset>
              <legend>Sperrdauer</legend>
              {(['1h', '24h', '7d', 'permanent', 'custom'] as const).map((duration) => (
                <label key={duration}>
                  <input
                    checked={banDuration === duration}
                    name="banDuration"
                    type="radio"
                    onChange={() => setBanDuration(duration)}
                  />
                  {labelForBanDuration(duration)}
                </label>
              ))}
            </fieldset>
            {banDuration === 'custom' ? (
              <label className="okey-admin-field">
                <span>Gesperrt bis</span>
                <input
                  type="datetime-local"
                  value={customBannedUntil}
                  onChange={(event) => setCustomBannedUntil(event.target.value)}
                />
              </label>
            ) : null}
            <label className="okey-admin-field">
              <span>Sperrgrund</span>
              <textarea
                required
                minLength={3}
                maxLength={240}
                value={banReason}
                onChange={(event) => setBanReason(event.target.value)}
                placeholder="Warum wird der Nutzer gesperrt?"
              />
            </label>
            <button className="okey-home-button" type="submit" disabled={!selectedUser || isBanSubmitting}>
              {isBanSubmitting ? 'Wird gespeichert …' : 'Nutzer sperren'}
            </button>
          </form>

          <form className="okey-admin-form" onSubmit={handleUnbanSubmit}>
            <label className="okey-admin-field">
              <span>Entsperrgrund</span>
              <input
                minLength={3}
                maxLength={240}
                value={unbanReason}
                onChange={(event) => setUnbanReason(event.target.value)}
                placeholder="Warum wird der Nutzer entsperrt?"
              />
            </label>
            <button className="okey-home-button okey-home-button-secondary" type="submit" disabled={!selectedUser || isBanSubmitting}>
              Nutzer entsperren
            </button>
          </form>
        </section>

        <section className="okey-admin-card" aria-labelledby="admin-delete-title">
          <h2 id="admin-delete-title">Nutzer löschen</h2>
          <p>Der Account wird anonymisiert und serverseitig für Online-Zugriff deaktiviert. Alte Räume, Spiele und Audit-Logs bleiben erhalten.</p>
          <form className="okey-admin-form" onSubmit={handleDeleteSubmit}>
            <label className="okey-admin-field">
              <span>Löschgrund</span>
              <textarea
                required
                minLength={3}
                maxLength={240}
                value={deleteReason}
                onChange={(event) => setDeleteReason(event.target.value)}
                placeholder="Warum wird der Nutzer gelöscht?"
              />
            </label>
            <label className="okey-admin-field">
              <span>Tippe LÖSCHEN zur Bestätigung</span>
              <input
                value={deleteConfirmation}
                onChange={(event) => setDeleteConfirmation(event.target.value)}
              />
            </label>
            <button className="okey-home-button okey-home-button-secondary" type="submit" disabled={!selectedUser || isDeleteSubmitting}>
              {isDeleteSubmitting ? 'Wird gelöscht …' : 'Nutzer dauerhaft löschen'}
            </button>
          </form>
        </section>

        <section className="okey-admin-card okey-admin-audit-card" aria-labelledby="admin-audit-title">
          <h2 id="admin-audit-title">Audit-Historie</h2>
          {audit.length === 0 ? <p>Noch keine Admin-Anpassungen für diesen Spieler.</p> : null}
          <ol className="okey-admin-audit-list">
            {audit.map((entry) => (
              <li key={entry.id}>
                <div>
                  <strong>{entry.amountDelta > 0 ? `+${entry.amountDelta}` : entry.amountDelta} Münzen</strong>
                  <span>
                    {entry.balanceBefore} → {entry.balanceAfter}
                  </span>
                </div>
                <p>{entry.reason}</p>
                <small>{new Date(entry.createdAt).toLocaleString('de-DE')}</small>
              </li>
            ))}
          </ol>
        </section>

        <section className="okey-admin-card okey-admin-audit-card" aria-labelledby="admin-ban-audit-title">
          <h2 id="admin-ban-audit-title">Sperr-Historie</h2>
          {banAudit.length === 0 ? <p>Noch keine Sperr-Historie für diesen Spieler.</p> : null}
          <ol className="okey-admin-audit-list">
            {banAudit.map((entry) => (
              <li key={entry.id}>
                <div>
                  <strong>{entry.action === 'ban' ? 'Sperre' : 'Entsperrung'}</strong>
                  <span>{entry.bannedUntil ? `bis ${new Date(entry.bannedUntil).toLocaleString('de-DE')}` : 'dauerhaft/aktiv'}</span>
                </div>
                <p>{entry.reason}</p>
                <small>{new Date(entry.createdAt).toLocaleString('de-DE')}</small>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </section>
  );
}

function createBanPayload(
  targetUserId: string,
  duration: BanDuration,
  customDateTime: string,
  reason: string,
): { targetUserId: string; reason: string; isPermanent: boolean; bannedUntil: string | null } | null {
  if (duration === 'permanent') {
    return { targetUserId, reason, isPermanent: true, bannedUntil: null };
  }

  const bannedUntil = duration === 'custom'
    ? new Date(customDateTime)
    : new Date(Date.now() + millisecondsForBanDuration(duration));

  if (Number.isNaN(bannedUntil.getTime()) || bannedUntil.getTime() <= Date.now()) {
    return null;
  }

  return { targetUserId, reason, isPermanent: false, bannedUntil: bannedUntil.toISOString() };
}

function millisecondsForBanDuration(duration: Exclude<BanDuration, 'permanent' | 'custom'>): number {
  switch (duration) {
    case '1h':
      return 60 * 60 * 1000;
    case '24h':
      return 24 * 60 * 60 * 1000;
    case '7d':
      return 7 * 24 * 60 * 60 * 1000;
  }
}

function labelForBanDuration(duration: BanDuration): string {
  switch (duration) {
    case '1h':
      return '1 Stunde';
    case '24h':
      return '24 Stunden';
    case '7d':
      return '7 Tage';
    case 'permanent':
      return 'Dauerhaft';
    case 'custom':
      return 'Eigenes Datum';
  }
}

function formatBanStatus(status: AdminUserBanStatus): string {
  if (status.state === 'temporary') {
    return `Gesperrt bis ${new Date(status.bannedUntil).toLocaleString('de-DE')}`;
  }

  if (status.state === 'permanent') {
    return 'Dauerhaft gesperrt';
  }

  return 'Aktiv';
}
