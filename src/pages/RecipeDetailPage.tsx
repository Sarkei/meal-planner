import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Copy,
  Heart,
  Loader2,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  Save,
  Send,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { navigate } from '../App';
import { RecipeEditor, emptyRecipeDraft } from '../components/RecipeEditor';
import { RecipeChatCard } from '../components/RecipeChatCard';
import { Modal } from '../components/Modal';
import type { Recipe, RecipeComment, RecipeDraft } from '../lib/types';
import { useConfirm } from '../components/ConfirmDialog';
import { Abschnitt, Badge, Karte, Kennzahl, Knopf, Leer, Skelett, Zeile } from '../components/kit';

function toDraft(recipe: Recipe): RecipeDraft {
  return {
    title: recipe.title,
    description: recipe.description,
    servings: recipe.servings,
    prepMinutes: recipe.prepMinutes,
    totalMinutes: recipe.totalMinutes,
    difficulty: recipe.difficulty,
    imageUrl: recipe.imageUrl,
    tags: recipe.tags,
    ingredients: recipe.ingredients.length ? recipe.ingredients : [{ name: '', amount: null, unit: '' }],
    steps: recipe.steps.length ? recipe.steps : [''],
    nutrition: recipe.nutrition,
  };
}

const DIFFICULTY_LABEL: Record<string, string> = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' };

/** Zutat-Menge: höchstens eine Nachkommastelle, Ziffern mit gleicher Breite. */
function menge(amount: number | null, unit: string, factor: number): string {
  if (amount == null) return unit;
  const wert = Math.round(amount * factor * 10) / 10;
  return `${wert} ${unit}`.trim();
}

export function RecipeDetailPage({ recipeId, from = '' }: { recipeId?: string; from?: string }) {
  const { user, activeHousehold, settings } = useAuth();
  /** Rückweg: aus der Wochenansicht geöffnet -> dorthin zurück (gleiche Woche), sonst Sammlung. */
  const fromWeek = from.startsWith('week');
  const weekParam = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('week');
  const backLabel = fromWeek ? 'Zurück zur Woche' : 'Sammlung';
  /**
   * Zurück geht einen Schritt im Verlauf — außer es gibt keinen Verlauf
   * (z. B. geteilter Link): dann führt ein fester Pfad in die Sammlung.
   */
  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) {
      window.history.back();
      return;
    }
    navigate(fromWeek ? (weekParam ? `week?w=${weekParam}` : 'week') : 'recipes');
  };
  const ask = useConfirm();
  const isNew = !recipeId || recipeId === 'new';
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [draft, setDraft] = useState<RecipeDraft>(emptyRecipeDraft);
  const [editing, setEditing] = useState(isNew);
  const [loading, setLoading] = useState(!isNew);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showRefine, setShowRefine] = useState(false);
  /** Nach dem Neuladen fragen, ob das Gericht künftig in der KI-Auswahl bleiben soll. */
  const [askAiFuture, setAskAiFuture] = useState<null | { title: string }>(null);
  const [portions, setPortions] = useState(2);
  const [comments, setComments] = useState<RecipeComment[]>([]);
  const [commentText, setCommentText] = useState('');

  const load = useCallback(async () => {
    if (isNew) {
      setEditing(true);
      setLoading(false);
      setDraft({ ...emptyRecipeDraft(), servings: settings.defaultServings });
      setPortions(settings.defaultServings);
      return;
    }
    setLoading(true);
    try {
      const data = await api<{ recipe: Recipe }>(`/recipes/${recipeId}`);
      setRecipe(data.recipe);
      setDraft(toDraft(data.recipe));
      setPortions(data.recipe.servings);
      const c = await api<{ comments: RecipeComment[] }>(`/recipes/${recipeId}/comments`);
      setComments(c.comments);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Rezept konnte nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  }, [isNew, recipeId, settings.defaultServings]);

  useEffect(() => {
    void load();
  }, [load]);

  const isAuthor = Boolean(recipe && user && recipe.authorId === user.id);
  const factor = useMemo(() => (recipe ? portions / Math.max(1, recipe.servings) : 1), [portions, recipe]);

  const save = async () => {
    if (!draft.title.trim() || draft.ingredients.every((i) => !i.name.trim()) || draft.steps.every((s) => !s.trim())) {
      setError('Titel, mindestens eine Zutat und ein Schritt sind Pflicht.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = {
        ...draft,
        ingredients: draft.ingredients.filter((i) => i.name.trim()),
        steps: draft.steps.map((s) => s.trim()).filter(Boolean),
      };
      if (recipe) {
        const data = await api<{ recipe: Recipe }>(`/recipes/${recipe.id}`, { method: 'PATCH', body });
        setRecipe(data.recipe);
        setDraft(toDraft(data.recipe));
        setEditing(false);
        setNotice('Änderungen gespeichert.');
      } else {
        const data = await api<{ recipe: Recipe }>('/recipes', {
          method: 'POST',
          body: { ...body, householdId: activeHousehold?.id },
        });
        setRecipe(data.recipe);
        setDraft(toDraft(data.recipe));
        setEditing(false);
        navigate(`recipe/${data.recipe.id}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Speichern fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  };

  const archiveBestaetigen = () => {
    if (!recipe) return;
    ask.oeffne({
      title: 'Rezept archivieren',
      text: `„${recipe.title}\" wird aus der Sammlung genommen, bleibt aber in der Datenbank erhalten.`,
      confirmLabel: 'Archivieren',
      onConfirm: () => archive(),
    });
  };

  const archive = async () => {
    if (!recipe) return;
    setBusy(true);
    try {
      await api(`/recipes/${recipe.id}`, { method: 'DELETE' });
      navigate('recipes');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Archivieren fehlgeschlagen.');
      setBusy(false);
    }
  };

  const copyRecipe = async () => {
    if (!recipe) return;
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ recipe: Recipe }>(`/recipes/${recipe.id}/copy`, {
        method: 'POST',
        body: { householdId: activeHousehold?.id },
      });
      navigate(`recipe/${data.recipe.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kopieren fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  };

  const toggleFavorite = async () => {
    if (!recipe) return;
    setRecipe({ ...recipe, favorite: !recipe.favorite });
    try {
      const data = await api<{ favorite: boolean }>(`/recipes/${recipe.id}/favorite`, { method: 'POST' });
      setRecipe((prev) => (prev ? { ...prev, favorite: data.favorite } : prev));
    } catch {
      void load();
    }
  };

  const rate = async (stars: number) => {
    if (!recipe) return;
    try {
      const data = await api<{ myRating: number; rating: number | null; ratingCount: number }>(
        `/recipes/${recipe.id}/rating`,
        { method: 'POST', body: { stars } },
      );
      setRecipe({ ...recipe, myRating: data.myRating, rating: data.rating, ratingCount: data.ratingCount });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bewertung fehlgeschlagen.');
    }
  };

  const sendComment = async () => {
    if (!recipe || commentText.trim().length < 2) return;
    setBusy(true);
    try {
      await api(`/recipes/${recipe.id}/comments`, { method: 'POST', body: { body: commentText.trim() } });
      setCommentText('');
      const c = await api<{ comments: RecipeComment[] }>(`/recipes/${recipe.id}/comments`);
      setComments(c.comments);
      setRecipe({ ...recipe, commentCount: c.comments.length });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kommentar fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  };

  const deleteComment = async (comment: RecipeComment) => {
    if (!recipe) return;
    await api(`/recipes/${recipe.id}/comments/${comment.id}`, { method: 'DELETE' });
    const c = await api<{ comments: RecipeComment[] }>(`/recipes/${recipe.id}/comments`);
    setComments(c.comments);
    setRecipe({ ...recipe, commentCount: c.comments.length });
  };

  if (loading) {
    return <DetailSkelett />;
  }

  if (error && !recipe && !isNew) {
    return (
      <div style={{ display: 'grid', gap: 16 }}>
        <div>
          <Knopf variante="still" klein onClick={goBack}>
            <ArrowLeft size={16} aria-hidden /> {backLabel}
          </Knopf>
        </div>
        <Karte variante="gross">
          <Leer
            titel="Rezept konnte nicht geladen werden"
            text={error}
            aktion={
              <div className="k-reihe" style={{ justifyContent: 'center' }}>
                <Knopf
                  variante="voll"
                  onClick={() => {
                    setError(null);
                    void load();
                  }}
                >
                  Erneut
                </Knopf>
              </div>
            }
          />
        </Karte>
      </div>
    );
  }

  const totalMinutes = recipe?.totalMinutes ?? recipe?.prepMinutes ?? null;

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Knopf variante="still" klein onClick={goBack}>
          <ArrowLeft size={16} aria-hidden /> {backLabel}
        </Knopf>
      </div>

      {recipe?.aiExcluded && (
        <Karte variante="flach">
          <div className="k-reihe" style={{ justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
              Nicht in der KI-Auswahl — dieses Gericht wird nicht mehr automatisch eingeplant.
            </span>
            <Knopf
              variante="still"
              klein
              onClick={() =>
                void (async () => {
                  if (!recipe) return;
                  await api(`/recipes/${recipe.id}/ai-exclude`, { method: 'POST', body: { excluded: false } });
                  setRecipe({ ...recipe, aiExcluded: false });
                  setNotice('Wieder in der KI-Auswahl.');
                })()
              }
            >
              Wieder aufnehmen
            </Knopf>
          </div>
        </Karte>
      )}

      {error && <Meldung ton="gefahr" text={error} />}
      {notice && <Meldung ton="ok" text={notice} />}

      {editing ? (
        <Karte variante="gross">
          <span className="k-label">{recipe ? 'Rezept bearbeiten' : 'Neues Rezept'}</span>
          <div style={{ marginTop: 14 }}>
            <RecipeEditor value={draft} onChange={setDraft} />
          </div>
          <div className="k-reihe" style={{ marginTop: 18 }}>
            <Knopf variante="voll" onClick={() => void save()} disabled={busy}>
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Save size={16} aria-hidden />} Speichern
            </Knopf>
            {recipe && (
              <Knopf
                variante="still"
                onClick={() => {
                  setDraft(toDraft(recipe));
                  setEditing(false);
                  setError(null);
                }}
              >
                <X size={16} aria-hidden /> Abbrechen
              </Knopf>
            )}
          </div>
        </Karte>
      ) : (
        recipe && (
          <>
            {/* Held: Titel, Zeit, Portionen — darunter die Aktionen. */}
            <section className="k-held k-kante" aria-label="Rezept">
              <span className="k-held__label">
                Rezept
                {recipe.source === 'ai' ? ' · per KI' : recipe.source === 'copied' ? ' · Kopie' : ''}
              </span>
              <h1 className="k-titel" style={{ marginTop: 6 }}>
                {recipe.title}
              </h1>
              {recipe.description && (
                <p className="k-unter" style={{ marginTop: 8 }}>
                  {recipe.description}
                </p>
              )}

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 14,
                  marginTop: 18,
                  maxWidth: 360,
                }}
              >
                <div>
                  <span className="k-held__zahl k-num">{totalMinutes != null ? totalMinutes : '—'}</span>
                  <span className="k-held__neben"> Minuten {recipe.prepMinutes != null ? `(davon ${recipe.prepMinutes} Vorbereitung)` : 'gesamt'}</span>
                </div>
                <div>
                  <span className="k-held__zahl k-num">{portions}</span>
                  <span className="k-held__neben"> {portions === 1 ? 'Portion' : 'Portionen'}</span>
                </div>
              </div>

              <div className="k-reihe" style={{ gap: 6, marginTop: 14 }}>
                <Badge ton="warn">
                  <Star size={11} aria-hidden /> {recipe.rating != null ? recipe.rating.toFixed(1) : '—'}{' '}
                  <span style={{ opacity: 0.7 }}>({recipe.ratingCount})</span>
                </Badge>
                <Badge>
                  <Users size={11} aria-hidden /> {recipe.favoriteCount}× gemerkt
                </Badge>
                <Badge>
                  <MessageCircle size={11} aria-hidden /> {recipe.commentCount}
                </Badge>
                {recipe.difficulty && <Badge>{DIFFICULTY_LABEL[recipe.difficulty] ?? recipe.difficulty}</Badge>}
                {recipe.authorName && <Badge>von {recipe.authorName}</Badge>}
              </div>

              {recipe.tags.length > 0 && (
                <div className="k-reihe" style={{ gap: 5, marginTop: 8 }}>
                  {recipe.tags.map((t) => (
                    <Badge key={t} ton="akzent">
                      {t}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="k-reihe" style={{ marginTop: 18 }}>
                <Knopf
                  variante={recipe.favorite ? 'voll' : 'rand'}
                  onClick={() => void toggleFavorite()}
                  aria-pressed={recipe.favorite}
                >
                  <Heart size={16} aria-hidden style={recipe.favorite ? { fill: 'currentColor' } : undefined} />
                  {recipe.favorite ? 'Favorit' : 'Merken'}
                </Knopf>
                {isAuthor ? (
                  <>
                    <Knopf onClick={() => setEditing(true)}>
                      <Pencil size={16} aria-hidden /> Bearbeiten
                    </Knopf>
                    <Knopf onClick={() => setShowRefine(true)}>
                      <Sparkles size={16} aria-hidden /> KI verfeinern
                    </Knopf>
                    <Knopf
                      variante="still"
                      style={{ color: 'var(--danger)' }}
                      onClick={() => archiveBestaetigen()}
                      disabled={busy}
                    >
                      <Trash2 size={16} aria-hidden /> Löschen
                    </Knopf>
                  </>
                ) : (
                  <Knopf onClick={() => void copyRecipe()} disabled={busy}>
                    <Copy size={16} aria-hidden /> Kopieren & anpassen
                  </Knopf>
                )}
              </div>
            </section>

            {/* Zutaten: eine Zeile pro Zutat, Menge rechts in Ziffernbreite. */}
            <Abschnitt
              titel="Zutaten"
              aktion={
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Knopf
                    variante="still"
                    kreis
                    aria-label="Weniger Portionen"
                    onClick={() => setPortions((p) => Math.max(1, p - 1))}
                    disabled={portions <= 1}
                  >
                    <Minus size={16} aria-hidden />
                  </Knopf>
                  <span
                    className="k-num"
                    style={{ minWidth: '5.5rem', textAlign: 'center', fontSize: 13, fontWeight: 640 }}
                  >
                    {portions} {portions === 1 ? 'Portion' : 'Portionen'}
                  </span>
                  <Knopf
                    variante="still"
                    kreis
                    aria-label="Mehr Portionen"
                    onClick={() => setPortions((p) => Math.min(24, p + 1))}
                    disabled={portions >= 24}
                  >
                    <Plus size={16} aria-hidden />
                  </Knopf>
                </div>
              }
            >
              <Karte variante="flach" style={{ padding: '4px 16px' }}>
                {recipe.ingredients.map((ing, i) => (
                  <Zeile key={i} titel={ing.name} wert={menge(ing.amount, ing.unit, factor)} />
                ))}
              </Karte>
              {portions !== recipe.servings && (
                <p style={{ margin: '8px 2px 0', fontSize: 12, color: 'var(--muted)' }}>
                  Umgerechnet von {recipe.servings} auf {portions} Portionen (Faktor{' '}
                  <span className="k-num">{(portions / Math.max(1, recipe.servings)).toFixed(2)}</span>).
                </p>
              )}
            </Abschnitt>

            {/* Zubereitung: nummerierte Liste, volle Breite. */}
            <Abschnitt titel="Zubereitung">
              <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 14 }}>
                {recipe.steps.map((step, i) => (
                  <li key={i} style={{ display: 'flex', gap: 12 }}>
                    <span
                      className="k-num"
                      style={{
                        flex: '0 0 auto',
                        display: 'grid',
                        placeItems: 'center',
                        width: 28,
                        height: 28,
                        borderRadius: 999,
                        background: 'var(--accent-soft)',
                        color: 'var(--accent-ink)',
                        fontSize: 12.5,
                        fontWeight: 700,
                      }}
                    >
                      {i + 1}
                    </span>
                    <span style={{ paddingTop: 3, fontSize: 14.5, lineHeight: 1.6 }}>{step}</span>
                  </li>
                ))}
              </ol>
            </Abschnitt>

            {/* Notizen und Kommentare */}
            <Abschnitt titel={`Notizen & Kommentare (${comments.length})`}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  className="k-eingabe"
                  style={{ flex: 1, minWidth: 0 }}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Wie ist es geworden? Tipps für andere?"
                  aria-label="Kommentar schreiben"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void sendComment();
                  }}
                />
                <Knopf
                  variante="voll"
                  kreis
                  aria-label="Kommentar senden"
                  onClick={() => void sendComment()}
                  disabled={busy || commentText.trim().length < 2}
                >
                  <Send size={17} aria-hidden />
                </Knopf>
              </div>

              {comments.length === 0 ? (
                <p style={{ margin: '12px 2px 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  Noch keine Kommentare — sei der erste.
                </p>
              ) : (
                <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
                  {comments.map((c) => (
                    <Karte key={c.id} variante="flach" style={{ padding: '10px 14px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 640, color: 'var(--muted)' }}>
                          {c.author} · {new Date(c.createdAt).toLocaleDateString('de-DE')}
                        </span>
                        {c.mine && (
                          <Knopf
                            variante="still"
                            kreis
                            aria-label="Kommentar löschen"
                            onClick={() => void deleteComment(c)}
                          >
                            <Trash2 size={15} aria-hidden />
                          </Knopf>
                        )}
                      </div>
                      <p style={{ margin: '4px 0 0', fontSize: 14, lineHeight: 1.55 }}>{c.body}</p>
                    </Karte>
                  ))}
                </div>
              )}
            </Abschnitt>

            {/* KI-Begleiter: eigene Karte, volle Breite. */}
            <Karte variante="ki" kante>
              <RecipeChatCard recipe={recipe} />
            </Karte>

            <div className="grid gap-3.5 md:grid-cols-2">
              <Karte>
                <span className="k-label">Deine Bewertung</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => void rate(n)}
                      aria-label={`${n} Sterne`}
                      aria-pressed={n <= (recipe.myRating ?? 0)}
                      style={{
                        display: 'grid',
                        placeItems: 'center',
                        width: 44,
                        height: 44,
                        padding: 0,
                        border: 0,
                        background: 'none',
                        cursor: 'pointer',
                        color: n <= (recipe.myRating ?? 0) ? 'var(--warn)' : 'var(--placeholder)',
                      }}
                    >
                      <Star
                        size={22}
                        aria-hidden
                        style={n <= (recipe.myRating ?? 0) ? { fill: 'var(--warn)' } : undefined}
                      />
                    </button>
                  ))}
                </div>
                <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  {recipe.myRating ? `Du hast ${recipe.myRating} von 5 Sternen gegeben.` : 'Noch nicht bewertet.'}
                </p>
              </Karte>

              <Karte>
                <span className="k-label">Nährwerte pro Portion</span>
                <div className="grid grid-cols-2 gap-3" style={{ marginTop: 8 }}>
                  {[
                    { key: 'kcal' as const, label: 'Kalorien', unit: '' },
                    { key: 'protein' as const, label: 'Protein', unit: 'g' },
                    { key: 'carbs' as const, label: 'Kohlenhydrate', unit: 'g' },
                    { key: 'fat' as const, label: 'Fett', unit: 'g' },
                  ].map(({ key, label, unit }) => (
                    <Kennzahl
                      key={key}
                      label={label}
                      wert={
                        recipe.nutrition?.[key] != null
                          ? `${Math.round(recipe.nutrition[key]!)}${unit ? ` ${unit}` : ''}`
                          : '—'
                      }
                    />
                  ))}
                </div>
                <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                  Bei {portions} Portionen insgesamt{' '}
                  <span className="k-num">
                    {recipe.nutrition?.kcal != null ? `${Math.round(Number(recipe.nutrition.kcal) * portions)} kcal` : '—'}
                  </span>
                  .
                </p>
              </Karte>
            </div>

            <Karte variante="flach">
              <span className="k-label">Details</span>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
                Angelegt: {new Date(recipe.createdAt).toLocaleDateString('de-DE')}
              </p>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
                Zuletzt geändert: {new Date(recipe.updatedAt).toLocaleDateString('de-DE')}
              </p>
              <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                Rezepte werden nicht gelöscht: „Archivieren" blendet sie nur aus, damit die Sammlung erhalten bleibt.
              </p>
            </Karte>
          </>
        )
      )}

      {showRefine && recipe && (
        <RefineModal
          householdId={recipe.householdId ?? activeHousehold?.id ?? ''}
          draft={draft}
          onClose={() => setShowRefine(false)}
          onRefined={(next) => {
            setDraft(next);
            setEditing(true);
            setShowRefine(false);
            setNotice('Die KI hat das Rezept überarbeitet — bitte prüfen und speichern.');
            if (recipeId) setAskAiFuture({ title: next.title || recipe?.title || 'Dieses Gericht' });
          }}
        />
      )}

      {ask.dialog}

      {askAiFuture && recipeId && (
        <AiFutureDialog
          title={askAiFuture.title}
          onDecide={(keep) => {
            const label = askAiFuture.title;
            setAskAiFuture(null);
            void (async () => {
              try {
                await api(`/recipes/${recipeId}/ai-exclude`, { method: 'POST', body: { excluded: !keep } });
                if (recipe) setRecipe({ ...recipe, aiExcluded: !keep });
                setNotice(
                  keep
                    ? `„${label}“ kann weiterhin von der KI eingeplant werden.`
                    : `„${label}“ wird nicht mehr automatisch eingeplant — in der Sammlung bleibt es erhalten.`,
                );
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Auswahl konnte nicht gespeichert werden.');
              }
            })();
          }}
        />
      )}
    </div>
  );
}

/** Ladezustand in Zielform: Kopf, Kennzahlen, Zutatenzeilen. */
function DetailSkelett() {
  return (
    <div style={{ display: 'grid', gap: 16 }} aria-busy="true">
      <Skelett hoehe={44} breite={128} radius={999} />
      <Karte variante="gross">
        <Skelett hoehe={11} breite={90} />
        <div style={{ height: 12 }} />
        <Skelett hoehe={30} breite="72%" />
        <div style={{ height: 12 }} />
        <Skelett hoehe={14} breite="88%" />
        <div style={{ height: 20 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
          <Skelett hoehe={48} radius={10} />
          <Skelett hoehe={48} radius={10} />
        </div>
        <div style={{ height: 18 }} />
        <div style={{ display: 'flex', gap: 6 }}>
          <Skelett hoehe={22} breite={70} radius={999} />
          <Skelett hoehe={22} breite={90} radius={999} />
          <Skelett hoehe={22} breite={58} radius={999} />
        </div>
      </Karte>
      <Karte>
        <Skelett hoehe={13} breite={110} />
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} style={{ marginTop: 14 }}>
            <Skelett hoehe={16} />
          </div>
        ))}
      </Karte>
    </div>
  );
}

/** Kurze Rückmeldung über der Seite: Fehler in Rot, Erfolg in Salbei. */
function Meldung({ ton, text }: { ton: 'ok' | 'gefahr'; text: string }) {
  return (
    <p
      role={ton === 'gefahr' ? 'alert' : 'status'}
      style={{
        margin: 0,
        borderRadius: 'var(--radius-sm)',
        padding: '10px 14px',
        fontSize: 13.5,
        fontWeight: 600,
        background: ton === 'ok' ? 'var(--success-soft)' : 'var(--danger-soft)',
        color: ton === 'ok' ? 'var(--success)' : 'var(--danger)',
      }}
    >
      {text}
    </p>
  );
}

/**
 * Frage nach dem Neuladen: Soll dieses Gericht künftig wieder in der KI-Auswahl landen?
 * Beide Antworten sind gleichwertig — „Nein“ nimmt es nur aus der automatischen Planung.
 */
function AiFutureDialog({ title, onDecide }: { title: string; onDecide: (keep: boolean) => void }) {
  const inhalt = (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        padding: 0,
        background: 'color-mix(in srgb, var(--bg) 55%, transparent)',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={{
          width: '100%',
          maxWidth: 440,
          display: 'grid',
          gap: 10,
          border: '1px solid var(--kante)',
          borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0',
          background: 'var(--surface)',
          boxShadow: 'var(--schatten-lg)',
          padding: 22,
          paddingBottom: 'calc(22px + env(safe-area-inset-bottom))',
        }}
      >
        <span className="k-label">Gericht neu geladen</span>
        <p style={{ margin: 0, fontSize: 14 }}>
          Soll <span style={{ fontWeight: 640 }}>„{title}“</span> künftig in der KI-Auswahl bleiben und wieder
          eingeplant werden?
        </p>
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
          „Nein“ nimmt es nur aus der automatischen Planung — in der Sammlung bleibt es erhalten.
        </p>
        <div style={{ display: 'grid', gap: 8, marginTop: 4 }}>
          <Knopf variante="voll" onClick={() => onDecide(true)}>
            Ja, weiter einplanen
          </Knopf>
          <Knopf variante="still" onClick={() => onDecide(false)}>
            Nein, nicht mehr
          </Knopf>
        </div>
      </div>
    </div>
  );
  return typeof document === 'undefined' ? inhalt : createPortal(inhalt, document.body);
}

function RefineModal({
  householdId,
  draft,
  onClose,
  onRefined,
}: {
  householdId: string;
  draft: RecipeDraft;
  onClose: () => void;
  onRefined: (draft: RecipeDraft) => void;
}) {
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ recipe: RecipeDraft }>('/ai/recipe/refine', {
        method: 'POST',
        body: { householdId, recipe: draft, request },
      });
      onRefined(data.recipe);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Die KI konnte das Rezept nicht überarbeiten.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="KI verfeinert das Rezept" subtitle="Änderungen landen im Editor — erst Speichern übernimmt sie" onClose={onClose}>
      <div style={{ display: 'grid', gap: 12 }}>
        <label className="k-feld" htmlFor="refine-wunsch">
          <span className="k-label">Was soll geändert werden?</span>
          <textarea
            id="refine-wunsch"
            className="k-eingabe"
            rows={3}
            style={{ minHeight: 96, paddingTop: 10, paddingBottom: 10, lineHeight: 1.5, resize: 'vertical' }}
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            placeholder="z. B. weniger Kalorien, mehr Protein, schärfer, ohne Sahne, für 6 Portionen"
          />
        </label>
        <Knopf variante="voll" onClick={() => void run()} disabled={busy || request.trim().length < 2}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Sparkles size={16} aria-hidden />}
          {busy ? 'Wird überarbeitet …' : 'Überarbeiten'}
        </Knopf>
        {error && <Meldung ton="gefahr" text={error} />}
      </div>
    </Modal>
  );
}
