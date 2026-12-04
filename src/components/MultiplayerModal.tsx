import { useEffect, useState } from 'react';
import { getBiomeById } from '../game/catalog';
import { soundEngine } from '../audio/soundEngine';
import type { PublicRoomInfo } from '../net/multiplayerClient';

interface MultiplayerModalProps {
  connected: boolean;
  roomCode: string | null;
  rooms: PublicRoomInfo[];
  playerName: string;
  remoteNames: string[];
  errorMsg: string | null;
  onChangeName: (name: string) => void;
  onHost: () => void;
  onJoin: (code: string) => void;
  onLeave: () => void;
  onStartGroupRace: () => void;
  onRefresh: () => void;
  onClose: () => void;
}

export function MultiplayerModal({
  connected,
  roomCode,
  rooms,
  playerName,
  remoteNames,
  errorMsg,
  onChangeName,
  onHost,
  onJoin,
  onLeave,
  onStartGroupRace,
  onRefresh,
  onClose,
}: MultiplayerModalProps) {
  const [joinInput, setJoinInput] = useState('');

  useEffect(() => {
    onRefresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="celebration-backdrop" onClick={onClose}>
      <div
        className="glass-panel celebration-card"
        style={{ width: 'min(540px, 100%)', textAlign: 'left', alignItems: 'stretch' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="subscreen-title" style={{ fontSize: 24 }}>
            👥 Play Together (Wi-Fi Co-op)
          </h2>
          <button
            type="button"
            className="icon-circle-btn"
            style={{ width: 42, height: 42, fontSize: 18 }}
            onClick={() => {
              soundEngine.playTap();
              onClose();
            }}
            aria-label="Close multiplayer window"
          >
            ✕
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <label htmlFor="rider-name-input" style={{ fontWeight: 800, fontSize: 14, color: '#5B2C8E' }}>
            Rider Name:
          </label>
          <input
            id="rider-name-input"
            type="text"
            maxLength={14}
            value={playerName}
            onChange={(e) => onChangeName(e.target.value)}
            className="pastel-input"
            placeholder="Princess"
          />
          <span
            className="stat-chip"
            style={{
              minHeight: 38,
              fontSize: 12,
              borderColor: connected ? '#6ECB93' : '#F279B8',
            }}
          >
            {connected ? '🟢 Online' : '🌸 Offline'}
          </span>
        </div>

        {errorMsg && (
          <div style={{ fontWeight: 800, color: '#C84B9E', fontSize: 14 }}>{errorMsg}</div>
        )}

        {roomCode ? (
          <div
            style={{
              background: '#FFFFFF',
              border: '3px solid #C9A4F7',
              borderRadius: 20,
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 800, color: '#7E46C2' }}>
              Share this Room Code on another iPad or browser:
            </div>
            <div
              style={{
                fontSize: 38,
                fontWeight: 900,
                letterSpacing: 8,
                textAlign: 'center',
                color: '#5B2C8E',
              }}
            >
              {roomCode}
            </div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#5B2C8E' }}>
              Riding Together ({remoteNames.length + 1}):{' '}
              {[playerName || 'You', ...remoteNames].join(', ')}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
              <button
                type="button"
                className="pill-btn pill-btn--primary"
                onClick={() => {
                  soundEngine.playFanfare();
                  onStartGroupRace();
                  onClose();
                }}
              >
                🏁 Start Group Race!
              </button>
              <button
                type="button"
                className="pill-btn"
                onClick={() => {
                  soundEngine.playTap();
                  onLeave();
                }}
              >
                👋 Leave Room
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="pill-btn pill-btn--primary"
              disabled={!connected}
              onClick={() => {
                soundEngine.playSparkle();
                onHost();
              }}
            >
              🌟 Host My Valley (Create Room Code)
            </button>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4-digit code"
                className="pastel-input"
                style={{ width: 150, textAlign: 'center', letterSpacing: 4, fontSize: 18 }}
              />
              <button
                type="button"
                className="pill-btn pill-btn--mint"
                disabled={!connected || joinInput.length < 4}
                onClick={() => {
                  soundEngine.playHappyNeigh();
                  onJoin(joinInput);
                }}
              >
                🐎 Join by Code
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 14, color: '#5B2C8E' }}>
                  Nearby Valleys on Wi-Fi:
                </strong>
                <button
                  type="button"
                  style={{ fontSize: 13, fontWeight: 800, color: '#7E46C2' }}
                  onClick={onRefresh}
                >
                  🔄 Refresh
                </button>
              </div>
              {rooms.length === 0 ? (
                <div style={{ fontSize: 13, fontWeight: 700, color: '#7E46C2' }}>
                  No valleys hosted yet — tap <strong>Host My Valley</strong> on one device, then tap
                  Join on the second iPad or laptop!
                </div>
              ) : (
                rooms.map((r) => {
                  const biome = getBiomeById(r.biomeId);
                  return (
                    <div
                      key={r.code}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: '#FFFFFF',
                        border: '2.5px solid #E6D6FC',
                        borderRadius: 16,
                        padding: '8px 12px',
                      }}
                    >
                      <div>
                        <strong style={{ color: '#5B2C8E' }}>
                          {biome.icon} {r.hostName}&apos;s Valley (#{r.code})
                        </strong>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#C84B9E' }}>
                          {biome.name} • {r.playerCount} rider{r.playerCount === 1 ? '' : 's'}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="pill-btn pill-btn--mint"
                        style={{ minHeight: 42, padding: '6px 14px', fontSize: 14 }}
                        onClick={() => {
                          soundEngine.playHappyNeigh();
                          onJoin(r.code);
                        }}
                      >
                        Join!
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
