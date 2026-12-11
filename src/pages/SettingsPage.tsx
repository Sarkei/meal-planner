import { useState, type ReactNode } from 'react';
import {
  Check,
  Download,
  Loader2,
  LogOut,
  Moon,
  Save,
  Sparkles,
  Sun,
  Trash2,
  MonitorSmartphone,
  Lock,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api, setToken } from '../lib/api';
import { navigate } from '../App';
import { ConnectCard } from '../components/ConnectCard';
import {
  ALLERGY_OPTIONS as ALLERGY_OPTIONS_BASE,
  APPLIANCE_OPTIONS as APPLIANCE_OPTIONS_BASE,
  CUISINE_OPTIONS as CUISINE_OPTIONS_BASE,
  DIET_OPTIONS as DIET_OPTIONS_BASE,
} from '../lib/preferences';
import { SLOTS, type Slot, type UserSettings } from '../lib/types';
import { TagListInput } from '../components/TagListInput';
import { useConfirm } from '../components/ConfirmDialog';
import PushKarte from '../components/PushKarte';
import { AppVersion } from '../components/AppVersion';
import { WidgetKopplung } from '../components/WidgetKopplung';
import {
  Abschnitt,
  Badge,
  Feld,
  Karte,
  Kennzahl,
  Knopf,
  Leer,
  Pille,
  Segment,
  Seitenkopf,
  Skelett,
  Zeile,
} from '../components/kit';

type Option = { value: string; label: string };

const APPLIANCE_OPTIONS = [...APPLIANCE_OPTIONS_BASE];
const DIET_OPTIONS = [...DIET_OPTIONS_BASE];
const CUISINE_OPTIONS = [...CUISINE_OPTIONS_BASE];
const ALLERGY_OPTIONS = [...ALLERGY_OPTIONS_BASE];

const TIME_OPTIONS: Option[] = [
  { value: '', label: 'Egal' },
  { value: '15', label: '15 min' },
  { value: '20', label: '20 min' },
  { value: '30', label: '30 min' },
  { value: '45', label: '45 min' },
  { value: '60', label: '60 min' },
  { value: '90', label: '90 min' },
];

const KCAL_OPTIONS: Option[] = [
  { value: '', label: 'Egal' },
  { value: '400', label: '400 kcal' },
  { value: '500', label: '500 kcal' },
  { value: '600', label: '600 kcal' },
  { value: '700', label: '700 kcal' },
  { value: '800', label: '800 kcal' },
];

/** Trefferfläche der Pillen: das Kit gibt 32 px vor, hier sind es 44 px. */
const pille: React.CSSProperties = { minHeight: 44, padding: '0 14px' };

/** Beschriftete Gruppe innerhalb einer Karte. */
function Gruppe({ titel, hinweis, children }: { titel: string; hinweis?: ReactNode; children: ReactNode }) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'grid', gap: 2 }}>
        <span className="k-label">{titel}</span>
        {hinweis ? (
          <span style={{ fontSize: 12.5, lineHeight: 1.5, color: 'var(--muted)' }}>{hinweis}</span>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function MultiOptionRow({
  label,
  options,
  selected,
  emptyLabel,
  onToggle,
  onClear,
  capitalize,
}: {
  label: string;
  options: readonly string[];
  selected: string[];
  emptyLabel: string;
  onToggle: (value: string) => void;
  onClear: () => void;
  capitalize?: boolean;
}) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <span className="k-label">{label}</span>
      <div className="k-reihe">
        <Pille aktiv={selected.length === 0} onClick={onClear} style={pille}>
          {emptyLabel}
        </Pille>
        {options.map((option) => {
          const active = selected.includes(option);
          return (
            <Pille
              key={option}
              aktiv={active}
              onClick={() => onToggle(option)}
              style={capitalize ? { ...pille, textTransform: 'capitalize' } : pille}
            >
              {option}
            </Pille>
          );
        })}
      </div>
    </div>
  );
}

function OptionRow({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: Option[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <span className="k-label">{label}</span>
      <div className="k-reihe">
        {options.map((option) => (
          <Pille
            key={option.value || 'none'}
            aktiv={selected === option.value}
            onClick={() => onSelect(option.value)}
            style={pille}
          >
            {option.label}
          </Pille>
        ))}
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { user, households, activeHousehold, loading, settings, updateSettings, applyTheme, refresh, logout } =
    useAuth();
  const ask = useConfirm();
  const [name, setName] = useState(user?.displayName ?? '');
  const [nameBusy, setNameBusy] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [wishes, setWishes] = useState(settings.specialWishes);

  const saveSettings = async (patch: Partial<UserSettings>) => {
    await updateSettings(patch);
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 1200);
  };

  const saveName = async () => {
    setNameBusy(true);
    try {
      await api('/auth/me', { method: 'PATCH', body: { displayName: name } });
      await refresh();
      setNameSaved(true);
      setTimeout(() => setNameSaved(false), 1500);
    } finally {
      setNameBusy(false);
    }
  };

  const changePassword = async () => {
    setPwBusy(true);
    setPwMsg(null);
    try {
      const data = await api<{ token: string }>('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setToken(data.token);
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg({ ok: true, text: 'Passwort geändert — andere Geräte sind abgemeldet.' });
    } catch (e) {
      setPwMsg({ ok: false, text: e instanceof Error ? e.message : 'Passwort konnte nicht geändert werden.' });
    } finally {
      setPwBusy(false);
    }
  };

  const exportData = async () => {
    setBusy(true);
    try {
      const [mine, favorites] = await Promise.all([
        api<{ recipes: unknown[] }>('/recipes?mine=1&limit=60'),
        api<{ recipes: unknown[] }>('/recipes/favorites'),
      ]);
      const bundle = {
        exportedAt: new Date().toISOString(),
        user: { email: user?.email, displayName: user?.displayName },
        settings,
        recipes: mine.recipes,
        favorites: favorites.recipes,
      };
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mealplanner-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setBusy(false);
    }
  };

  const logoutAllBestaetigen = () =>
    ask.oeffne({
      title: 'Überall abmelden',
      text: 'Du wirst auf allen Geräten abgemeldet und musst dich neu anmelden.',
      confirmLabel: 'Abmelden',
      onConfirm: () => logoutAll(),
    });

  const logoutAll = async () => {
    const data = await api<{ tokenVersion: number }>('/auth/logout-all', { method: 'POST', body: {} });
    // Der eigene Token ist damit auch ungültig — neu einloggen.
    setToken(null);
    logout();
    void data;
  };

  const deleteAccountBestaetigen = () =>
    ask.oeffne({
      title: 'Konto löschen',
      text: 'Dein Konto und alle zugehörigen Daten werden gelöscht. Das lässt sich nicht rückgängig machen.',
      confirmLabel: 'Endgültig löschen',
      danger: true,
      onConfirm: () => deleteAccount(),
    });

  const deleteAccount = async () => {
    setBusy(true);
    setDeleteError(null);
    try {
      await api('/auth/me', { method: 'DELETE', body: { password: deletePassword } });
      logout();
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Konto konnte nicht gelöscht werden.');
    } finally {
      setBusy(false);
    }
  };

  const toggleSlot = (slot: Slot) => {
    const current = settings.defaultSlots;
    const next = current.includes(slot) ? current.filter((s) => s !== slot) : [...current, slot];
    void saveSettings({ defaultSlots: next.length ? next : ['abend'] });
  };

  const vorgabenZahl =
    settings.diets.length +
    settings.cuisines.length +
    settings.allergies.length +
    settings.appliances.length +
    settings.dislikes.length;

  const kopf = (
    <Seitenkopf augenbraue="Profil" titel="Einstellungen" unter="Name, Vorgaben, Geräte und Konto an einer Stelle." />
  );

  // Zustand: lädt — Skelett in der Form der fertigen Seite.
  if (loading) {
    return (
      <div style={{ display: 'grid', gap: 22 }}>
        {kopf}
        <Karte variante="gross" kante>
          <Skelett hoehe={12} breite={90} />
          <div style={{ marginTop: 14, display: 'grid', gap: 8 }}>
            <Skelett hoehe={34} breite="58%" radius={10} />
            <Skelett hoehe={14} breite="40%" />
          </div>
          <div style={{ marginTop: 18, display: 'grid', gap: 12, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            <Skelett hoehe={62} radius={10} />
            <Skelett hoehe={62} radius={10} />
            <Skelett hoehe={62} radius={10} />
          </div>
        </Karte>
        {[0, 1, 2].map((i) => (
          <Karte key={i}>
            <Skelett hoehe={12} breite={120} />
            <div style={{ marginTop: 14, display: 'grid', gap: 10 }}>
              <Skelett hoehe={46} radius={10} />
              <Skelett hoehe={46} radius={10} />
              <Skelett hoehe={46} radius={10} />
            </div>
          </Karte>
        ))}
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 22 }}>
      {kopf}

      {/* Held: Identität — Name und Haushalt führen die Seite. */}
      <section className="k-held" aria-label="Konto">
        <span className="k-held__label">Dein Konto</span>
        <h2
          style={{
            margin: '8px 0 0',
            fontSize: 'clamp(26px, 6vw, 38px)',
            fontWeight: 680,
            letterSpacing: '-0.04em',
            lineHeight: 1.05,
          }}
        >
          {user?.displayName ?? 'Ohne Namen'}
        </h2>
        <p className="k-held__neben" style={{ marginTop: 6 }}>
          {activeHousehold ? `Haushalt ${activeHousehold.name}` : 'Noch kein Haushalt verbunden'}
          {households.length > 1 ? ` · ${households.length} Haushalte` : ''}
        </p>
        <p className="k-held__neben" style={{ marginTop: 2 }}>
          {user?.email ?? ''}
        </p>
        <div
          style={{
            marginTop: 16,
            display: 'grid',
            gap: 10,
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          }}
        >
          <Kennzahl wert={settings.defaultServings} label="Portionen" />
          <Kennzahl wert={settings.defaultSlots.length} label="Mahlzeiten" />
          <Kennzahl wert={vorgabenZahl} label="Vorgaben" />
        </div>
      </section>

      {/* Zustand: leer — ohne Haushalt fehlt der Bezug für Kopplung und Planung. */}
      {households.length === 0 ? (
        <Karte>
          <Leer
            titel="Noch kein Haushalt"
            text="Rezepte, Wochenplan und Einkaufsliste hängen am Haushalt. Leg einen an oder tritt mit einem Einladungscode bei."
            aktion={
              <Knopf variante="voll" onClick={() => navigate('household')}>
                Zum Haushalt
              </Knopf>
            }
          />
        </Karte>
      ) : null}

      <Abschnitt titel="Profil">
        <Karte>
          <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--muted)' }}>
            Name und E-Mail-Adresse deines Kontos.
          </p>
          <div style={{ display: 'grid', gap: 12 }}>
            <Feld label="Anzeigename" value={name} onChange={(e) => setName(e.target.value)} />
            <Feld label="E-Mail" value={user?.email ?? ''} disabled readOnly />
          </div>
          <div className="k-reihe" style={{ marginTop: 14 }}>
            <Knopf
              variante="voll"
              onClick={() => void saveName()}
              disabled={nameBusy || name.trim().length < 2}
            >
              {nameBusy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Speichern
            </Knopf>
            {nameSaved ? <Badge ton="ok">Gespeichert</Badge> : null}
          </div>
        </Karte>
      </Abschnitt>

      <Abschnitt
        titel="Vorgaben"
        aktion={settingsSaved ? <Badge ton="ok">Einstellung gespeichert</Badge> : null}
      >
        <Karte>
          <p style={{ margin: '0 0 18px', fontSize: 13, lineHeight: 1.55, color: 'var(--muted)' }}>
            Diese Angaben nutzt der Assistent automatisch, wenn du Rezepte oder Wochen erstellen lässt.
          </p>

          <div style={{ display: 'grid', gap: 20 }}>
            <Gruppe titel="Portionen (Standard)">
              <Segment
                label="Portionen"
                optionen={[1, 2, 3, 4, 6, 8].map((n) => ({ wert: String(n), label: `${n}` }))}
                wert={String(settings.defaultServings)}
                onChange={(v) => void saveSettings({ defaultServings: Number(v) })}
              />
            </Gruppe>

            <Gruppe titel="Standard-Mahlzeiten für „KI plant die Woche“">
              <div className="k-reihe">
                {SLOTS.map((s) => (
                  <Pille
                    key={s.id}
                    aktiv={settings.defaultSlots.includes(s.id)}
                    onClick={() => toggleSlot(s.id)}
                    style={pille}
                  >
                    {s.label}
                  </Pille>
                ))}
              </div>
            </Gruppe>

            <MultiOptionRow
              label="Ernährungsform (Mehrfachauswahl)"
              options={DIET_OPTIONS}
              selected={settings.diets}
              emptyLabel="Keine Vorgabe"
              capitalize
              onClear={() => void saveSettings({ diets: [] })}
              onToggle={(value) =>
                void saveSettings({
                  diets: settings.diets.includes(value)
                    ? settings.diets.filter((d) => d !== value)
                    : [...settings.diets, value].slice(0, 8),
                })
              }
            />

            <MultiOptionRow
              label="Allergien & Abneigungen (Mehrfachauswahl)"
              options={ALLERGY_OPTIONS}
              selected={settings.allergies}
              emptyLabel="Keine Allergien"
              onClear={() => void saveSettings({ allergies: [] })}
              onToggle={(option) =>
                void saveSettings({
                  allergies: settings.allergies.includes(option)
                    ? settings.allergies.filter((a) => a !== option)
                    : [...settings.allergies, option].slice(0, 12),
                })
              }
            />

            <Gruppe
              titel="Diese Lebensmittel mag ich nicht"
              hinweis="Die KI meidet sie in Rezepten und Wochenplänen. Einzeln eintragen, Enter hängt an."
            >
              <TagListInput
                value={settings.dislikes}
                onChange={(dislikes) => void saveSettings({ dislikes })}
                placeholder="z. B. Rosenkohl, Leber, Koriander"
              />
            </Gruppe>

            <MultiOptionRow
              label="Präferierte Küche (Mehrfachauswahl)"
              options={CUISINE_OPTIONS}
              selected={settings.cuisines}
              emptyLabel="Egal"
              onClear={() => void saveSettings({ cuisines: [] })}
              onToggle={(value) =>
                void saveSettings({
                  cuisines: settings.cuisines.includes(value)
                    ? settings.cuisines.filter((c) => c !== value)
                    : [...settings.cuisines, value].slice(0, 10),
                })
              }
            />

            <Gruppe
              titel="Küchengeräte, die ich benutzen kann"
              hinweis="Die KI schlägt nur Rezepte vor, die mit diesen Geräten machbar sind."
            >
              <div className="k-reihe">
                {APPLIANCE_OPTIONS.map((option) => {
                  const active = settings.appliances.includes(option);
                  return (
                    <Pille
                      key={option}
                      aktiv={active}
                      onClick={() =>
                        void saveSettings({
                          appliances: active
                            ? settings.appliances.filter((a) => a !== option)
                            : [...settings.appliances, option].slice(0, 12),
                        })
                      }
                      style={pille}
                    >
                      {option}
                    </Pille>
                  );
                })}
              </div>
            </Gruppe>

            <OptionRow
              label="Max. Zubereitungszeit"
              options={TIME_OPTIONS}
              selected={settings.maxMinutes == null ? '' : String(settings.maxMinutes)}
              onSelect={(v) => void saveSettings({ maxMinutes: v === '' ? null : Number(v) })}
            />

            <OptionRow
              label="Kalorienziel pro Portion"
              options={KCAL_OPTIONS}
              selected={settings.kcalTarget == null ? '' : String(settings.kcalTarget)}
              onSelect={(v) => void saveSettings({ kcalTarget: v === '' ? null : Number(v) })}
            />
          </div>
        </Karte>
      </Abschnitt>

      <Abschnitt titel="Assistent">
        <Karte>
          <div style={{ display: 'grid', gap: 20 }}>
            <Gruppe titel="KI-Rezepte automatisch als Favorit">
              <Segment
                label="KI-Rezepte automatisch als Favorit"
                optionen={[
                  { wert: 'true', label: 'Ja' },
                  { wert: 'false', label: 'Nein' },
                ]}
                wert={String(settings.aiAutoFavorite)}
                onChange={(v) => void saveSettings({ aiAutoFavorite: v === 'true' })}
              />
            </Gruppe>

            <Gruppe titel="Sonderwünsche für die KI">
              <textarea
                className="k-eingabe"
                style={{ minHeight: 92, padding: '10px 14px', lineHeight: 1.5, resize: 'vertical' }}
                rows={3}
                value={wishes}
                onChange={(e) => setWishes(e.target.value)}
                placeholder="z. B. mag keine Rosinen, Kinder essen gern Nudeln, bitte viel Gemüse, keine Fertigprodukte"
              />
              <div className="k-reihe">
                <Knopf
                  variante="rand"
                  onClick={() => void saveSettings({ specialWishes: wishes })}
                  disabled={wishes === settings.specialWishes}
                >
                  <Save size={15} /> Sonderwünsche speichern
                </Knopf>
                {wishes !== settings.specialWishes ? (
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>noch nicht gespeichert</span>
                ) : null}
              </div>
            </Gruppe>
          </div>
        </Karte>
      </Abschnitt>

      <Abschnitt titel="Design">
        <Karte>
          <Gruppe titel="Erscheinungsbild">
            <Segment
              label="Erscheinungsbild"
              optionen={[
                {
                  wert: 'system',
                  label: (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <MonitorSmartphone size={15} aria-hidden /> System
                    </span>
                  ),
                },
                {
                  wert: 'light',
                  label: (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Sun size={15} aria-hidden /> Hell
                    </span>
                  ),
                },
                {
                  wert: 'dark',
                  label: (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Moon size={15} aria-hidden /> Dunkel
                    </span>
                  ),
                },
              ]}
              wert={settings.theme}
              onChange={(id) => {
                applyTheme(id);
                void saveSettings({ theme: id });
              }}
            />
          </Gruppe>
        </Karte>
      </Abschnitt>

      <Abschnitt titel="Benachrichtigungen">
        <PushKarte beschreibung="Nachrichten aufs Handy, auch wenn die App geschlossen ist." />
      </Abschnitt>

      <Abschnitt titel="Geräte">
        <div style={{ display: 'grid', gap: 14 }}>
          <Karte>
            <div style={{ display: 'grid', gap: 10 }}>
              <Zeile
                titel="Daten exportieren"
                neben="Eigene Rezepte, Favoriten und Einstellungen als JSON."
                aktion={
                  <Knopf onClick={() => void exportData()} disabled={busy}>
                    {busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Export
                  </Knopf>
                }
              />
              <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: 'var(--muted)' }}>
                Beim Export bekommst du deine eigenen Rezepte, deine Favoriten und deine Einstellungen als JSON.
              </p>
            </div>
          </Karte>
          <ConnectCard />
        </div>
      </Abschnitt>

      <Abschnitt titel="Konto">
        <div style={{ display: 'grid', gap: 14 }}>
          <Karte>
            <div className="k-reihe" style={{ marginBottom: 12, color: 'var(--muted)' }}>
              <Lock size={16} aria-hidden />
              <span className="k-label" style={{ color: 'var(--ink)' }}>
                Passwort ändern
              </span>
            </div>
            <div style={{ display: 'grid', gap: 12 }}>
              <Feld
                label="Aktuelles Passwort"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
              />
              <Feld
                label="Neues Passwort (min. 8 Zeichen)"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className="k-reihe" style={{ marginTop: 14 }}>
              <Knopf
                variante="voll"
                onClick={() => void changePassword()}
                disabled={pwBusy || !currentPassword || newPassword.length < 8}
              >
                {pwBusy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Passwort speichern
              </Knopf>
            </div>
            {pwMsg ? (
              <div
                style={{
                  marginTop: 12,
                  display: 'grid',
                  gap: 8,
                  justifyItems: 'start',
                }}
              >
                <p
                  role={pwMsg.ok ? undefined : 'alert'}
                  style={{
                    margin: 0,
                    fontSize: 13,
                    lineHeight: 1.5,
                    color: pwMsg.ok ? 'var(--success)' : 'var(--danger)',
                  }}
                >
                  {pwMsg.text}
                </p>
                {!pwMsg.ok ? (
                  <Knopf onClick={() => void changePassword()} disabled={pwBusy}>
                    {pwBusy ? <Loader2 size={15} className="animate-spin" /> : null} Erneut
                  </Knopf>
                ) : null}
              </div>
            ) : null}
          </Karte>

          <Karte>
            <Zeile
              titel="Auf allen Geräten abmelden"
              neben="Beendet alle Sitzungen, auch auf dem Tablet."
              aktion={
                <Knopf onClick={() => logoutAllBestaetigen()}>
                  <LogOut size={15} /> Abmelden
                </Knopf>
              }
            />
          </Karte>

          <Karte
            style={{
              background: 'var(--danger-soft)',
              borderColor: 'color-mix(in srgb, var(--danger) 24%, var(--line))',
            }}
          >
            <div style={{ display: 'grid', gap: 10 }}>
              <span className="k-label" style={{ color: 'var(--danger)' }}>
                Konto löschen
              </span>
              <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: 'var(--muted)' }}>
                Entfernt Konto, eigene Haushalte und Mitgliedschaften. Erstellte Rezepte bleiben anonymisiert in der
                Sammlung erhalten. Haushalte mit weiteren Personen musst du vorher verlassen.
              </p>
              <div style={{ display: 'grid', gap: 10 }}>
                <Feld
                  label="Passwort zur Bestätigung"
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  autoComplete="current-password"
                />
                <div>
                  <Knopf
                    disabled={busy || deletePassword.length < 1}
                    onClick={() => deleteAccountBestaetigen()}
                    style={{ color: 'var(--danger)', borderColor: 'var(--danger)' }}
                  >
                    {busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Konto löschen
                  </Knopf>
                </div>
              </div>
              {deleteError ? (
                <div style={{ display: 'grid', gap: 8, justifyItems: 'start' }}>
                  <p role="alert" style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--danger)' }}>
                    {deleteError}
                  </p>
                  <Knopf onClick={() => deleteAccountBestaetigen()} disabled={busy || deletePassword.length < 1}>
                    Erneut
                  </Knopf>
                </div>
              ) : null}
            </div>
          </Karte>
        </div>
      </Abschnitt>

      <Abschnitt titel="App-Fassung">
        <div style={{ display: 'grid', gap: 14 }}>
          <Karte>
            <div className="k-reihe" style={{ marginBottom: 6, color: 'var(--muted)' }}>
              <Sparkles size={15} aria-hidden />
              <span style={{ fontSize: 12.5 }}>Was hier läuft und was es sonst gibt.</span>
            </div>
            <AppVersion />
          </Karte>
          <WidgetKopplung />
        </div>
      </Abschnitt>

      {ask.dialog}
    </div>
  );
}
