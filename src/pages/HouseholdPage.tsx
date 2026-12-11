import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Check,
  Copy,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api, formatWeekLabel } from '../lib/api';
import type { HouseholdMember, HouseholdPreferences, Slot } from '../lib/types';
import { EMPTY_HOUSEHOLD_PREFERENCES } from '../lib/types';
import {
  ALLERGY_OPTIONS,
  APPLIANCE_OPTIONS,
  CUISINE_OPTIONS,
  DIET_OPTIONS,
} from '../lib/preferences';
import { WEEKDAYS, SLOTS } from '../lib/types';
import { PlanWeekModal } from '../components/PlanWeekModal';
import { TagListInput } from '../components/TagListInput';
import { Collapsible } from '../components/Collapsible';
import { useConfirm } from '../components/ConfirmDialog';
import { Abschnitt, Badge, Feld, Karte, Knopf, Leer, Pille, Seitenkopf, Skelett, Zeile } from '../components/kit';

type ChipGroupProps = {
  label: string;
  hint?: string;
  options: readonly string[];
  selected: string[];
  emptyLabel: string;
  onToggle: (value: string) => void;
  onClear: () => void;
};

function ChipGroup({ label, hint, options, selected, emptyLabel, onToggle, onClear }: ChipGroupProps) {
  return (
    <div className="k-feld">
      <span className="k-label">{label}</span>
      {hint && <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: 'var(--muted)' }}>{hint}</p>}
      <div className="k-reihe">
        <Pille aktiv={selected.length === 0} style={{ minHeight: 44 }} onClick={onClear}>
          {emptyLabel}
        </Pille>
        {options.map((option) => (
          <Pille
            key={option}
            aktiv={selected.includes(option)}
            style={{ minHeight: 44 }}
            onClick={() => onToggle(option)}
          >
            {option}
          </Pille>
        ))}
      </div>
    </div>
  );
}

/** Überschrift einer Vorgaben-Gruppe — klein, ruhig, ohne eigene Farbe. */
function Gruppe({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <div
      className="k-karte k-karte--flach"
      style={{ display: 'grid', gap: 14, padding: 14, borderRadius: 'var(--radius-sm)' }}
    >
      <span className="k-label" style={{ letterSpacing: '0.02em' }}>
        {titel}
      </span>
      {children}
    </div>
  );
}

export function HouseholdPage() {
  const { activeHousehold, households, refresh, selectHousehold, user } = useAuth();
  const ask = useConfirm();
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [loading, setLoading] = useState(Boolean(activeHousehold));
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [prefs, setPrefs] = useState<HouseholdPreferences>(EMPTY_HOUSEHOLD_PREFERENCES);
  const [prefsSaved, setPrefsSaved] = useState(false);

  const savePrefs = useCallback(
    async (change: Partial<HouseholdPreferences>) => {
      if (!activeHousehold) return;
      const next = { ...prefs, ...change };
      setPrefs(next);
      try {
        const data = await api<{ preferences: HouseholdPreferences }>(
          `/households/${activeHousehold.id}/preferences`,
          { method: 'PUT', body: next },
        );
        setPrefs(data.preferences);
        setPrefsSaved(true);
        window.setTimeout(() => setPrefsSaved(false), 1800);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Speichern fehlgeschlagen.');
      }
    },
    [activeHousehold, prefs],
  );

  const load = useCallback(async () => {
    if (!activeHousehold) {
      setMembers([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await api<{ members: HouseholdMember[]; preferences?: HouseholdPreferences }>(
        `/households/${activeHousehold.id}`,
      );
      setMembers(data.members);
      setPrefs(data.preferences ?? EMPTY_HOUSEHOLD_PREFERENCES);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Haushalt konnte nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  }, [activeHousehold]);

  useEffect(() => {
    void load();
  }, [load]);

  const join = async () => {
    if (joinCode.trim().length < 4) return;
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ household: { id: string }; alreadyMember: boolean }>('/households/join', {
        method: 'POST',
        body: { code: joinCode.trim() },
      });
      setJoinCode('');
      await refresh();
      selectHousehold(data.household.id);
      setInfo(data.alreadyMember ? 'Du warst schon Mitglied dieses Haushalts.' : 'Haushalt beigetreten.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Beitritt fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    if (newName.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ household: { id: string } }>('/households', {
        method: 'POST',
        body: { name: newName.trim() },
      });
      setNewName('');
      await refresh();
      selectHousehold(data.household.id);
      setInfo('Haushalt angelegt.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Haushalt konnte nicht angelegt werden.');
    } finally {
      setBusy(false);
    }
  };

  const meldungen = (
    <>
      {error && (
        <div
          role="alert"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '10px 14px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--danger-soft)',
            color: 'var(--danger)',
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          <span style={{ minWidth: 0 }}>{error}</span>
          <Knopf variante="still" style={{ color: 'var(--danger)' }} onClick={() => void load()}>
            Erneut
          </Knopf>
        </div>
      )}
      {info && (
        <div
          role="status"
          style={{
            padding: '10px 14px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--success-soft)',
            color: 'var(--success)',
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          {info}
        </div>
      )}
    </>
  );

  // ── Noch kein Haushalt: erstellen oder beitreten ────────────────────────────
  if (households.length === 0) {
    return (
      <div style={{ display: 'grid', gap: 18 }}>
        <Seitenkopf
          augenbraue="Haushalt"
          titel={`Willkommen, ${user?.displayName.split(' ')[0]}`}
          unter="Du bist noch in keinem Haushalt. Ein Haushalt ist die gemeinsame Küche: Wochenpläne, Einkaufsliste und Mitglieder hängen daran. Rezepte in der Sammlung funktionieren auch ohne."
        />
        {meldungen}

        <div className="k-raster k-raster--zwei">
          <Karte kante>
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="k-reihe">
                <Plus size={16} aria-hidden />
                <span style={{ fontWeight: 640, letterSpacing: '-0.02em' }}>Haushalt erstellen</span>
              </div>
              <p className="k-unter">Für dich allein oder als Startpunkt für Familie und Mitbewohner.</p>
              <Feld
                label="Name des Haushalts"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="z. B. Unsere Küche oder WG-Küche"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void create();
                }}
              />
              <Knopf variante="voll" onClick={() => void create()} disabled={busy || newName.trim().length < 2}>
                {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Plus size={16} aria-hidden />}
                Haushalt erstellen
              </Knopf>
            </div>
          </Karte>

          <Karte kante>
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="k-reihe">
                <UserPlus size={16} aria-hidden />
                <span style={{ fontWeight: 640, letterSpacing: '-0.02em' }}>Haushalt beitreten</span>
              </div>
              <p className="k-unter">Du hast einen Einladungscode bekommen? Dann hier eintragen.</p>
              <Feld
                label="Einladungscode"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="CODE"
                maxLength={12}
                style={{ letterSpacing: '0.2em', textTransform: 'uppercase' }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void join();
                }}
              />
              <Knopf onClick={() => void join()} disabled={busy || joinCode.trim().length < 4}>
                <UserPlus size={16} aria-hidden /> Beitreten
              </Knopf>
            </div>
          </Karte>
        </div>
      </div>
    );
  }

  if (!activeHousehold) {
    return (
      <div style={{ display: 'grid', gap: 18 }}>
        <Seitenkopf augenbraue="Haushalt" titel="Haushalt" />
        <Karte variante="gross" kante>
          <div style={{ display: 'grid', gap: 14 }}>
            <Skelett hoehe={11} breite={110} radius={6} />
            <Skelett hoehe={30} breite="60%" radius={8} />
            <Skelett hoehe={44} radius={999} />
            <Skelett hoehe={11} breite={160} radius={6} />
          </div>
          <p className="k-unter" style={{ marginTop: 14 }}>
            Haushalt wird geladen …
          </p>
        </Karte>
      </div>
    );
  }

  const isOwner = activeHousehold.role === 'owner';

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeHousehold.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('Kopieren hat nicht geklappt — Code bitte manuell abschreiben.');
    }
  };

  const rotateCode = async () => {
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ inviteCode: string }>(`/households/${activeHousehold.id}/invite-code`, { method: 'POST' });
      setInfo(`Neuer Code: ${data.inviteCode}`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Code konnte nicht erneuert werden.');
    } finally {
      setBusy(false);
    }
  };

  const entfernenBestaetigen = (member: HouseholdMember) =>
    ask.oeffne({
      title: 'Mitglied entfernen',
      text: `${member.displayName} aus dem Haushalt entfernen? Die gemeinsamen Pläne bleiben bestehen.`,
      confirmLabel: 'Entfernen',
      danger: true,
      onConfirm: () => removeMember(member),
    });

  const removeMember = async (member: HouseholdMember) => {
    setBusy(true);
    try {
      await api(`/households/${activeHousehold.id}/members/${member.userId}`, { method: 'DELETE' });
      await load();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mitglied konnte nicht entfernt werden.');
    } finally {
      setBusy(false);
    }
  };

  const verlassenBestaetigen = () =>
    ask.oeffne({
      title: isOwner ? 'Haushalt löschen' : 'Haushalt verlassen',
      text: isOwner
        ? 'Der ganze Haushalt inklusive aller Wochenpläne wird gelöscht. Das lässt sich nicht rückgängig machen.'
        : 'Du verlässt den Haushalt. Deine eigenen Rezepte bleiben erhalten.',
      confirmLabel: isOwner ? 'Endgültig löschen' : 'Verlassen',
      danger: true,
      onConfirm: () => leave(),
    });

  const leave = async () => {
    setBusy(true);
    try {
      if (isOwner) await api(`/households/${activeHousehold.id}?force=1`, { method: 'DELETE' });
      else await api(`/households/${activeHousehold.id}/members/${user!.id}`, { method: 'DELETE' });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Aktion fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <Seitenkopf augenbraue="Organisieren" titel="Haushalt" />

      {/* Held: Name des Haushalts und die Zahl, an der alles hängt. */}
      <section className="k-held" aria-label="Aktiver Haushalt">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 18,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <span className="k-held__label">Aktiver Haushalt</span>
            <span
              style={{
                display: 'block',
                marginTop: 2,
                fontSize: 24,
                fontWeight: 660,
                letterSpacing: '-0.03em',
                lineHeight: 1.15,
              }}
            >
              {activeHousehold.name}
            </span>
            <span className="k-held__neben">
              {activeHousehold.memberCount} {activeHousehold.memberCount === 1 ? 'Person' : 'Personen'} · du bist{' '}
              {isOwner ? 'Besitzer' : 'Mitglied'}
            </span>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span className="k-held__label">Mitglieder</span>
            <span className="k-held__zahl">{activeHousehold.memberCount}</span>
          </div>
        </div>
      </section>

      {/* Einladungscode: eine große, kopierbare Zahl statt eines kleinen Feldes. */}
      <Karte kante>
        <div style={{ display: 'grid', gap: 12 }}>
          <span className="k-held__label">Einladungscode</span>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
            }}
          >
            <span
              className="k-verlauf k-num"
              style={{ fontSize: 'clamp(28px, 7vw, 40px)', fontWeight: 680, letterSpacing: '0.16em', lineHeight: 1 }}
            >
              {activeHousehold.inviteCode}
            </span>
            <div className="k-reihe">
              <Knopf
                variante="voll"
                onClick={() => void copyCode()}
                aria-label={`Einladungscode ${activeHousehold.inviteCode} kopieren`}
              >
                {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
                {copied ? 'Kopiert' : 'Kopieren'}
              </Knopf>
              {isOwner && (
                <Knopf onClick={() => void rotateCode()} disabled={busy}>
                  <RefreshCw size={16} aria-hidden /> Neu
                </Knopf>
              )}
            </div>
          </div>
          <p className="k-unter">
            Wer diesen Code hat, kann dem Haushalt beitreten und sieht ab dann die Wochenpläne dieses Haushalts.
          </p>
        </div>
      </Karte>

      {meldungen}

      <Abschnitt titel="Wochenplan">
        <Karte>
          <div className="k-kopfreihe">
            <p className="k-unter" style={{ margin: 0 }}>
              Tage, Mahlzeiten, Portionen und Modus für eine Woche wählen. Was du hier einträgst, gilt nur für diesen
              Plan — die Vorgaben darunter bleiben unverändert.
            </p>
            <Knopf variante="voll" onClick={() => setShowPlanModal(true)} style={{ flexShrink: 0 }}>
              <Sparkles size={16} aria-hidden /> Woche planen
            </Knopf>
          </div>
        </Karte>
      </Abschnitt>

      <Abschnitt titel="Mitglieder">
        <Karte>
          {loading ? (
            <div style={{ display: 'grid', gap: 16 }}>
              {[62, 48, 55].map((breite, index) => (
                <div key={index} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Skelett hoehe={14} breite={`${breite}%`} radius={7} />
                  <Skelett hoehe={22} breite={74} radius={999} />
                </div>
              ))}
            </div>
          ) : members.length === 0 ? (
            <Leer
              titel="Noch niemand dabei"
              text="Teile den Einladungscode oben — dann erscheinen die Personen hier mit ihrer Rolle."
              aktion={
                <Knopf variante="voll" onClick={() => void copyCode()}>
                  <Copy size={16} aria-hidden /> Code kopieren
                </Knopf>
              }
            />
          ) : (
            members.map((m) => (
              <Zeile
                key={m.userId}
                titel={
                  <>
                    {m.displayName}
                    {m.userId === user?.id ? (
                      <span style={{ fontWeight: 500, color: 'var(--muted)' }}> (du)</span>
                    ) : null}
                  </>
                }
                neben={m.email}
                wert={<Badge ton={m.role === 'owner' ? 'akzent' : 'neutral'}>{m.role === 'owner' ? 'Besitzer' : 'Mitglied'}</Badge>}
                aktion={
                  isOwner && m.role !== 'owner' ? (
                    <Knopf
                      variante="still"
                      kreis
                      aria-label={`${m.displayName} entfernen`}
                      onClick={() => entfernenBestaetigen(m)}
                    >
                      <Trash2 size={16} aria-hidden />
                    </Knopf>
                  ) : undefined
                }
              />
            ))
          )}
        </Karte>
      </Abschnitt>

      <Abschnitt titel="Vorgaben">
        <Collapsible
          title="Vorgaben für den Haushalt"
          summary={[
            prefs.diets.join(', '),
            prefs.cuisines.join(', '),
            prefs.allergies.length ? `ohne ${prefs.allergies.join(', ')}` : '',
            prefs.dislikes.length ? `${prefs.dislikes.length} Abneigungen` : '',
            prefs.appliances.length ? `${prefs.appliances.length} Geräte` : '',
            `${prefs.planDays.length} Tage · ${prefs.planSlots.length} Mahlzeit(en) · ${prefs.planServings} Port.`,
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          <div className="k-kopfreihe">
            <p className="k-unter" style={{ margin: 0 }}>
              Gilt für alle Mitglieder: Wochenplan, KI-Vorschläge und als Filter-Vorlage in der Rezeptsammlung.
            </p>
            {prefsSaved && (
              <Badge ton="ok">
                <Check size={12} aria-hidden /> gespeichert
              </Badge>
            )}
          </div>

          {/* 1. Wochenplan — bestimmt, was und wie viel geplant wird */}
          <Gruppe titel="Wochenplan">
            <div className="k-feld">
              <span className="k-label">An welchen Tagen?</span>
              <div className="k-reihe">
                {WEEKDAYS.map((day, index) => {
                  const active = prefs.planDays.includes(index);
                  return (
                    <Pille
                      key={day}
                      aktiv={active}
                      style={{ minHeight: 44 }}
                      onClick={() => {
                        const next = active
                          ? prefs.planDays.filter((d) => d !== index)
                          : [...prefs.planDays, index].sort();
                        void savePrefs({ planDays: next.length ? next : [index] });
                      }}
                    >
                      {day.slice(0, 2)}
                    </Pille>
                  );
                })}
              </div>
            </div>

            <div className="k-feld">
              <span className="k-label">Welche Mahlzeiten?</span>
              <div className="k-reihe">
                {[
                  { id: 'fruehstueck', label: 'Frühstück' },
                  { id: 'mittag', label: 'Mittag' },
                  { id: 'abend', label: 'Abend' },
                  { id: 'snack', label: 'Snack' },
                ].map((slot) => {
                  const active = prefs.planSlots.includes(slot.id);
                  return (
                    <Pille
                      key={slot.id}
                      aktiv={active}
                      style={{ minHeight: 44 }}
                      onClick={() => {
                        const next = active
                          ? prefs.planSlots.filter((s) => s !== slot.id)
                          : [...prefs.planSlots, slot.id];
                        void savePrefs({ planSlots: next.length ? next : [slot.id] });
                      }}
                    >
                      {slot.label}
                    </Pille>
                  );
                })}
              </div>
            </div>

            <div className="k-reihe" style={{ justifyContent: 'space-between' }}>
              <div style={{ maxWidth: 140 }}>
                <Feld
                  label="Portionen pro Mahlzeit"
                  type="number"
                  min={1}
                  max={12}
                  value={prefs.planServings}
                  style={{ textAlign: 'center' }}
                  onChange={(e) => setPrefs({ ...prefs, planServings: Number(e.target.value) || 1 })}
                  onBlur={() => void savePrefs({ planServings: prefs.planServings })}
                />
              </div>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  minHeight: 44,
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'var(--muted)',
                }}
              >
                <input
                  type="checkbox"
                  checked={prefs.autoPlan}
                  onChange={(e) => void savePrefs({ autoPlan: e.target.checked })}
                  style={{ width: 20, height: 20, accentColor: 'var(--accent)' }}
                />
                Freitags die Folgewoche vorbauen
              </label>
            </div>
            <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: 'var(--muted)' }}>
              Danach richtet sich jeder erzeugte Plan — auch der, den die App freitags automatisch vorbaut.
            </p>
          </Gruppe>

          {/* 2. Ernährung */}
          <Gruppe titel="Ernährung">
            <ChipGroup
              label="Ernährungsform"
              options={DIET_OPTIONS}
              selected={prefs.diets}
              emptyLabel="Egal"
              onClear={() => void savePrefs({ diets: [] })}
              onToggle={(value) =>
                void savePrefs({
                  diets: prefs.diets.includes(value)
                    ? prefs.diets.filter((d) => d !== value)
                    : [...prefs.diets, value].slice(0, 8),
                })
              }
            />
            <ChipGroup
              label="Allergien & Unverträglichkeiten"
              options={ALLERGY_OPTIONS}
              selected={prefs.allergies}
              emptyLabel="Keine Allergien"
              onClear={() => void savePrefs({ allergies: [] })}
              onToggle={(value) =>
                void savePrefs({
                  allergies: prefs.allergies.includes(value)
                    ? prefs.allergies.filter((a) => a !== value)
                    : [...prefs.allergies, value].slice(0, 12),
                })
              }
            />
            <div className="k-feld">
              <span className="k-label">Lebensmittel, die niemand mag</span>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>Einzeln eintragen, Enter hängt an.</p>
              <TagListInput
                value={prefs.dislikes}
                onChange={(dislikes) => void savePrefs({ dislikes })}
                placeholder="z. B. Rosenkohl, Leber"
              />
            </div>
          </Gruppe>

          {/* 3. Küche und Geräte */}
          <Gruppe titel="Küche & Geräte">
            <ChipGroup
              label="Präferierte Küche"
              options={CUISINE_OPTIONS}
              selected={prefs.cuisines}
              emptyLabel="Egal"
              onClear={() => void savePrefs({ cuisines: [] })}
              onToggle={(value) =>
                void savePrefs({
                  cuisines: prefs.cuisines.includes(value)
                    ? prefs.cuisines.filter((c) => c !== value)
                    : [...prefs.cuisines, value].slice(0, 10),
                })
              }
            />
            <ChipGroup
              label="Geräte im Haushalt"
              hint="Die KI plant nur Rezepte, die mit diesen Küchengeräten machbar sind."
              options={APPLIANCE_OPTIONS}
              selected={prefs.appliances}
              emptyLabel="Keine Angabe"
              onClear={() => void savePrefs({ appliances: [] })}
              onToggle={(value) =>
                void savePrefs({
                  appliances: prefs.appliances.includes(value)
                    ? prefs.appliances.filter((a) => a !== value)
                    : [...prefs.appliances, value].slice(0, 12),
                })
              }
            />
          </Gruppe>

          {/* 4. Notiz */}
          <label className="k-feld">
            <span className="k-label">Besonderheiten</span>
            <textarea
              className="k-eingabe"
              style={{ minHeight: 88, resize: 'vertical' }}
              placeholder="z. B. keine scharfen Gerichte für die Kinder, samstags immer Pizza"
              value={prefs.note}
              maxLength={400}
              onChange={(e) => setPrefs({ ...prefs, note: e.target.value })}
              onBlur={() => void savePrefs({ note: prefs.note })}
            />
          </label>
        </Collapsible>
      </Abschnitt>

      <Abschnitt titel="Haushalte">
        <Karte>
          {households.map((h) => (
            <Zeile
              key={h.id}
              titel={h.name}
              neben={`${h.memberCount} ${h.memberCount === 1 ? 'Person' : 'Personen'} · ${
                h.role === 'owner' ? 'Besitzer' : 'Mitglied'
              }`}
              aktion={
                h.id === activeHousehold.id ? (
                  <Badge ton="akzent">aktiv</Badge>
                ) : (
                  <Knopf onClick={() => selectHousehold(h.id)}>
                    Wechseln
                  </Knopf>
                )
              }
            />
          ))}

          <div className="k-raster k-raster--zwei" style={{ marginTop: 16 }}>
            <div style={{ display: 'grid', gap: 10 }}>
              <Feld
                label="Haushalt anlegen"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="z. B. Unsere Küche oder WG-Küche"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void create();
                }}
              />
              <Knopf variante="voll" onClick={() => void create()} disabled={busy || newName.trim().length < 2}>
                <Plus size={16} aria-hidden /> Anlegen
              </Knopf>
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              <Feld
                label="Mit Code beitreten"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="CODE"
                maxLength={12}
                style={{ letterSpacing: '0.2em', textTransform: 'uppercase' }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void join();
                }}
              />
              <Knopf onClick={() => void join()} disabled={busy || joinCode.trim().length < 4}>
                <UserPlus size={16} aria-hidden /> Beitreten
              </Knopf>
            </div>
          </div>
        </Karte>
      </Abschnitt>

      {showPlanModal && (
        <PlanWeekModal
          householdId={activeHousehold.id}
          prefs={prefs}
          onClose={() => setShowPlanModal(false)}
          onDone={(info) => setInfo(`${info.created} neu geplant, ${info.reused} aus der Sammlung (${formatWeekLabel(info.weekStart)}).`)}
        />
      )}

      <Abschnitt titel="Verlassen und löschen">
        <Karte variante="flach">
          <div className="k-kopfreihe">
            <p className="k-unter" style={{ margin: 0 }}>
              {isOwner
                ? 'Der ganze Haushalt inklusive aller Wochenpläne wird gelöscht. Das lässt sich nicht rückgängig machen.'
                : 'Du verlässt den Haushalt. Deine eigenen Rezepte bleiben erhalten.'}
            </p>
            <Knopf
              variante="still"
              style={{ color: 'var(--danger)', flexShrink: 0 }}
              onClick={() => verlassenBestaetigen()}
              disabled={busy}
            >
              <LogOut size={16} aria-hidden /> {isOwner ? 'Haushalt löschen' : 'Haushalt verlassen'}
            </Knopf>
          </div>
        </Karte>
      </Abschnitt>

      {ask.dialog}
    </div>
  );
}

const PLAN_SLOTS: { id: Slot; label: string }[] = SLOTS.filter((s) => s.id !== 'snack');
