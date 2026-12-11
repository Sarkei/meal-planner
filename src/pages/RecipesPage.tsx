import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import {
  ChefHat,
  Clock,
  Heart,
  Loader2,
  Plus,
  ScanBarcode,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ALLERGY_OPTIONS, CUISINE_OPTIONS, DIET_OPTIONS, KCAL_OPTIONS, TIME_OPTIONS } from '../lib/preferences';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { navigate } from '../App';
import ChefkochSuche from '../components/ChefkochSuche';
import { Modal } from '../components/Modal';
import { Abschnitt, Badge, Feld, Karte, Knopf, Leer, Pille, Segment, Skelett } from '../components/kit';
import {
  buildRecipeQuery,
  type Facets,
  type HouseholdPreferences,
  type Recipe,
  type RecipeQuery,
  type UserSettings,
} from '../lib/types';

type Tab = 'all' | 'favorites' | 'mine' | 'chefkoch';
const PAGE_SIZE = 24;

const SORTS: { id: NonNullable<RecipeQuery['sort']>; label: string }[] = [
  { id: 'newest', label: 'Neueste' },
  { id: 'rating', label: 'Beste Bewertung' },
  { id: 'popular', label: 'Beliebteste' },
  { id: 'quickest', label: 'Schnellste' },
  { id: 'title', label: 'A–Z' },
];

/** Pillen sind am Handy das meistgetippte Ziel der Filter — daher 44 px hoch. */
const PILLE: CSSProperties = { minHeight: 44 };

export function RecipesPage() {
  const { activeHousehold, settings } = useAuth();
  const [tab, setTab] = useState<Tab>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<NonNullable<RecipeQuery['sort']>>('newest');
  const [tags, setTags] = useState<string[]>([]);
  const [diets, setDiets] = useState<string[]>([]);
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [excludedAllergens, setExcludedAllergens] = useState<string[]>([]);
  const [maxMinutes, setMaxMinutes] = useState<number | ''>('');
  const [maxKcal, setMaxKcal] = useState<number | ''>('');
  const [minProtein, setMinProtein] = useState<number | ''>('');
  const [source, setSource] = useState<'' | 'ai' | 'manual' | 'copied'>('');
  const [authorId, setAuthorId] = useState<number | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [total, setTotal] = useState(0);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [householdPrefs, setHouseholdPrefs] = useState<HouseholdPreferences | null>(null);

  // Haushalts-Vorgaben als Filter-Vorlage laden
  useEffect(() => {
    if (!activeHousehold) {
      setHouseholdPrefs(null);
      return;
    }
    api<{ preferences: HouseholdPreferences }>(`/households/${activeHousehold.id}/preferences`)
      .then((data) => setHouseholdPrefs(data.preferences))
      .catch(() => setHouseholdPrefs(null));
  }, [activeHousehold?.id]);

  const applyHouseholdPrefs = () => {
    if (!householdPrefs) return;
    setDiets(householdPrefs.diets);
    setCuisines(householdPrefs.cuisines);
    setExcludedAllergens(householdPrefs.allergies);
    setMaxMinutes(householdPrefs.maxMinutes ?? '');
  };

  const activeFilters = useMemo(
    () =>
      [
        tags.length > 0,
        diets.length > 0,
        cuisines.length > 0,
        excludedAllergens.length > 0,
        maxMinutes !== '',
        maxKcal !== '',
        minProtein !== '',
        source !== '',
        authorId != null,
      ].filter(Boolean).length,
    [tags, diets, cuisines, excludedAllergens, maxMinutes, maxKcal, minProtein, source, authorId],
  );

  const load = useCallback(
    async (offset = 0) => {
      if (offset === 0) setLoading(true);
      else setLoadingMore(true);
      setError(null);
      try {
        const base: RecipeQuery = {
          q: query.trim() || undefined,
          tags,
          diets,
          cuisines,
          excludeAllergens: excludedAllergens,
          sort,
          maxMinutes: maxMinutes === '' ? null : Number(maxMinutes),
          maxKcal: maxKcal === '' ? null : Number(maxKcal),
          minProtein: minProtein === '' ? null : Number(minProtein),
          source,
          authorId,
          favorites: tab === 'favorites',
          mine: tab === 'mine',
          limit: PAGE_SIZE,
          offset,
        };
        const data = await api<{ recipes: Recipe[]; total: number }>(`/recipes?${buildRecipeQuery(base)}`);
        setRecipes((prev) => (offset === 0 ? data.recipes : [...prev, ...data.recipes]));
        setTotal(data.total);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Rezepte konnten nicht geladen werden.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [query, tags, diets, cuisines, excludedAllergens, sort, maxMinutes, maxKcal, minProtein, source, authorId, tab],
  );

  useEffect(() => {
    const t = setTimeout(() => void load(0), 220);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    void (async () => {
      try {
        setFacets(await api<Facets>('/recipes/facets'));
      } catch {
        setFacets(null);
      }
    })();
  }, []);

  const toggleFavorite = async (recipe: Recipe) => {
    setRecipes((prev) =>
      prev.map((r) =>
        r.id === recipe.id
          ? { ...r, favorite: !r.favorite, favoriteCount: Math.max(0, r.favoriteCount + (r.favorite ? -1 : 1)) }
          : r,
      ),
    );
    try {
      await api(`/recipes/${recipe.id}/favorite`, { method: 'POST' });
    } catch {
      void load(0);
    }
  };

  const toggleIn = (list: string[], value: string, max = 12) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value].slice(0, max);

  const toggleTag = (tag: string) => {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag].slice(0, 8)));
  };

  const resetFilters = () => {
    setTags([]);
    setDiets([]);
    setCuisines([]);
    setExcludedAllergens([]);
    setMaxMinutes('');
    setMaxKcal('');
    setMinProtein('');
    setSource('');
    setAuthorId(null);
  };

  const emptyText =
    tab === 'favorites'
      ? 'Noch keine Favoriten — tippe bei einem Rezept auf das Herz.'
      : tab === 'mine'
        ? 'Du hast selbst noch keine Rezepte angelegt.'
        : 'Keine Rezepte gefunden — Filter zurücksetzen oder selbst eines anlegen.';

  /** Suchbegriff oder gesetzter Filter: dann führt „Filter zurücksetzen" weiter. */
  const eingeschraenkt = activeFilters > 0 || query.trim().length > 0;
  const anzahl = facets ? facets.totals.recipes : total;
  const anzahlText = (loading || error) && !facets ? '—' : String(anzahl);
  const sammlungText = facets
    ? `${facets.totals.favorites} Favoriten · ${facets.totals.ratings} Bewertungen`
    : 'Gemeinsame Sammlung aller Haushalte';

  const tabs: { wert: Tab; label: string }[] = [
    { wert: 'all', label: 'Alle' },
    { wert: 'favorites', label: 'Favoriten' },
    { wert: 'mine', label: 'Meine' },
    { wert: 'chefkoch', label: 'Chefkoch' },
  ];

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {/* Held: wie viele Rezepte in der Sammlung liegen — und die Suche. */}
      <section className="k-held k-kante" aria-label="Rezeptsammlung">
        <span className="k-held__label">Rezepte</span>
        <div className="k-kopfreihe" style={{ marginTop: 8 }}>
          <div style={{ display: 'grid', gap: 2 }}>
            {loading && !facets ? (
              <Skelett hoehe={46} breite={112} radius={10} />
            ) : anzahlText === '—' ? (
              <span className="k-held__neben" style={{ fontSize: 20 }}>
                —
              </span>
            ) : (
              <span className="k-held__zahl k-num">{anzahlText}</span>
            )}
            <span className="k-held__neben">{sammlungText}</span>
          </div>
          <Knopf variante="voll" onClick={() => setShowNew(true)}>
            <Plus size={17} aria-hidden /> Neues Rezept
          </Knopf>
        </div>

        <div style={{ position: 'relative', marginTop: 16 }}>
          <Search
            size={17}
            aria-hidden
            style={{
              position: 'absolute',
              left: 14,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--placeholder)',
              pointerEvents: 'none',
            }}
          />
          <input
            className="k-eingabe"
            style={{ paddingLeft: 42 }}
            placeholder="Titel, Zutat oder Autor suchen …"
            aria-label="Rezepte durchsuchen"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </section>

      {/* Bereich der Sammlung: vier Pillen, die am 360-px-Gerät umbrechen statt zu scrollen. */}
      <div className="k-reihe" role="group" aria-label="Bereich der Rezeptsammlung" style={{ gap: 6 }}>
        {tabs.map((t) => (
          <Pille key={t.wert} style={PILLE} aktiv={tab === t.wert} onClick={() => setTab(t.wert)}>
            {t.label}
          </Pille>
        ))}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <select
          className="k-eingabe"
          style={{ flex: '1 1 190px', minWidth: 0, maxWidth: 240 }}
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          aria-label="Sortierung"
        >
          {SORTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <Knopf
          variante={activeFilters ? 'voll' : 'rand'}
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
          aria-controls="rezept-filter"
        >
          <SlidersHorizontal size={16} aria-hidden /> Filter{activeFilters ? ` (${activeFilters})` : ''}
        </Knopf>
      </div>

      {showFilters && (
        <Karte variante="flach" id="rezept-filter">
          <div style={{ display: 'grid', gap: 18 }}>
            <Filtergruppe label="Ernährungsform">
              <Pille style={PILLE} aktiv={diets.length === 0} onClick={() => setDiets([])}>
                Egal
              </Pille>
              {DIET_OPTIONS.map((option) => (
                <Pille
                  key={option}
                  style={PILLE}
                  aktiv={diets.includes(option)}
                  onClick={() => setDiets((prev) => toggleIn(prev, option))}
                >
                  {option}
                </Pille>
              ))}
            </Filtergruppe>

            <Filtergruppe label="Küche">
              <Pille style={PILLE} aktiv={cuisines.length === 0} onClick={() => setCuisines([])}>
                Egal
              </Pille>
              {CUISINE_OPTIONS.map((option) => (
                <Pille
                  key={option}
                  style={PILLE}
                  aktiv={cuisines.includes(option)}
                  onClick={() => setCuisines((prev) => toggleIn(prev, option))}
                >
                  {option}
                </Pille>
              ))}
            </Filtergruppe>

            <Filtergruppe label="Allergien ausschließen">
              <Pille style={PILLE} aktiv={excludedAllergens.length === 0} onClick={() => setExcludedAllergens([])}>
                Keine Allergien
              </Pille>
              {ALLERGY_OPTIONS.map((option) => (
                <Pille
                  key={option}
                  style={PILLE}
                  aktiv={excludedAllergens.includes(option)}
                  onClick={() => setExcludedAllergens((prev) => toggleIn(prev, option, 14))}
                >
                  ohne {option}
                </Pille>
              ))}
            </Filtergruppe>

            <Filtergruppe label="Zeit bis auf dem Tisch">
              {TIME_OPTIONS.map((option) => (
                <Pille
                  key={option.value || 'any'}
                  style={PILLE}
                  aktiv={String(maxMinutes) === option.value}
                  onClick={() => setMaxMinutes(option.value === '' ? '' : Number(option.value))}
                >
                  {option.label}
                </Pille>
              ))}
            </Filtergruppe>

            <Filtergruppe label="Kalorien höchstens">
              {KCAL_OPTIONS.map((option) => (
                <Pille
                  key={option.value || 'any'}
                  style={PILLE}
                  aktiv={String(maxKcal) === option.value}
                  onClick={() => setMaxKcal(option.value === '' ? '' : Number(option.value))}
                >
                  {option.label}
                </Pille>
              ))}
            </Filtergruppe>

            <div style={{ maxWidth: 220 }}>
              <Feld
                label="Min. Protein (g)"
                type="number"
                min={0}
                value={minProtein}
                onChange={(e) => setMinProtein(e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="z. B. 25"
              />
            </div>

            <Filtergruppe label="Quelle">
              {[
                { id: '' as const, label: 'Egal' },
                { id: 'ai' as const, label: 'Per KI erstellt' },
                { id: 'manual' as const, label: 'Selbst geschrieben' },
                { id: 'copied' as const, label: 'Kopiert' },
              ].map((s) => (
                <Pille key={s.id || 'egal'} style={PILLE} aktiv={source === s.id} onClick={() => setSource(s.id)}>
                  {s.label}
                </Pille>
              ))}
            </Filtergruppe>

            {facets && facets.authors.length > 1 && (
              <Filtergruppe label="Autor">
                {facets.authors.slice(0, 12).map((a) => (
                  <Pille
                    key={a.id}
                    style={PILLE}
                    aktiv={authorId === a.id}
                    onClick={() => setAuthorId(authorId === a.id ? null : a.id)}
                  >
                    {a.name} <span className="k-num" style={{ opacity: 0.6 }}>{a.count}</span>
                  </Pille>
                ))}
              </Filtergruppe>
            )}

            {facets && facets.tags.length > 0 && (
              <Filtergruppe label="Tags">
                {facets.tags.map((t) => (
                  <Pille key={t.tag} style={PILLE} aktiv={tags.includes(t.tag)} onClick={() => toggleTag(t.tag)}>
                    {t.tag} <span className="k-num" style={{ opacity: 0.6 }}>{t.count}</span>
                  </Pille>
                ))}
              </Filtergruppe>
            )}

            <div className="k-reihe">
              {householdPrefs &&
                (householdPrefs.diets.length > 0 ||
                  householdPrefs.cuisines.length > 0 ||
                  householdPrefs.allergies.length > 0 ||
                  householdPrefs.maxMinutes != null) && (
                  <Knopf
                    variante="still"
                    klein
                    onClick={applyHouseholdPrefs}
                    title="Ernährungsform, Küche, Allergien und Zeitvorgabe des Haushalts übernehmen"
                  >
                    <Users size={15} aria-hidden /> Haushalt übernehmen
                  </Knopf>
                )}
              {activeFilters > 0 && (
                <Knopf variante="still" klein onClick={resetFilters}>
                  <X size={15} aria-hidden /> Filter zurücksetzen
                </Knopf>
              )}
            </div>
          </div>
        </Karte>
      )}

      <Abschnitt
        titel={
          loading
            ? 'Wird geladen …'
            : error && recipes.length === 0
              ? 'Rezepte nicht geladen'
              : `${total} ${total === 1 ? 'Rezept' : 'Rezepte'}${eingeschraenkt ? ' gefunden' : ''}`
        }
      >
        {error && recipes.length > 0 && (
          <Karte variante="flach" style={{ marginBottom: 12 }}>
            <div className="k-reihe" style={{ justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--danger)', fontSize: 13.5, fontWeight: 600 }}>{error}</span>
              <Knopf
                klein
                onClick={() => {
                  setError(null);
                  void load(0);
                }}
              >
                Erneut
              </Knopf>
            </div>
          </Karte>
        )}

        {tab === 'chefkoch' ? (
          /* Chefkoch: eigene Suche statt der eigenen Sammlung. */
          <Karte variante="flach">
            <ChefkochSuche onUebernommen={() => void load()} />
          </Karte>
        ) : loading ? (
          <RezeptSkelett />
        ) : error ? (
          <Karte variante="gross">
            <Leer
              titel="Rezepte konnten nicht geladen werden"
              text={error}
              aktion={
                <Knopf
                  variante="voll"
                  onClick={() => {
                    setError(null);
                    void load(0);
                  }}
                >
                  Erneut
                </Knopf>
              }
            />
          </Karte>
        ) : recipes.length === 0 ? (
          <Karte variante="gross">
            <Leer
              bild={
                <span
                  aria-hidden
                  style={{
                    display: 'grid',
                    placeItems: 'center',
                    width: 52,
                    height: 52,
                    borderRadius: 999,
                    background: 'var(--accent-soft)',
                    color: 'var(--accent-ink)',
                  }}
                >
                  <ChefHat size={24} />
                </span>
              }
              titel={
                eingeschraenkt
                  ? 'Kein Rezept passt zu diesen Filtern'
                  : tab === 'favorites'
                    ? 'Noch keine Favoriten'
                    : tab === 'mine'
                      ? 'Noch keine eigenen Rezepte'
                      : 'Dein Kochbuch ist noch leer'
              }
              text={
                eingeschraenkt
                  ? 'Die Sammlung hat Rezepte — nur keines mit dieser Kombination. Ein Filter weniger reicht meistens.'
                  : emptyText
              }
              aktion={
                <div className="k-reihe" style={{ justifyContent: 'center' }}>
                  {eingeschraenkt ? (
                    <Knopf
                      variante="voll"
                      onClick={() => {
                        resetFilters();
                        setQuery('');
                      }}
                    >
                      <X size={16} aria-hidden /> Filter zurücksetzen
                    </Knopf>
                  ) : (
                    <>
                      <Knopf variante="voll" onClick={() => navigate('recipe/new')}>
                        <Plus size={16} aria-hidden /> Rezept anlegen
                      </Knopf>
                      <Knopf onClick={() => setShowNew(true)}>
                        <Sparkles size={16} aria-hidden /> KI fragen
                      </Knopf>
                    </>
                  )}
                </div>
              }
            />
          </Karte>
        ) : (
          <>
            <div className="grid gap-3.5 md:grid-cols-2">
              {recipes.map((recipe) => (
                <RezeptKarte
                  key={recipe.id}
                  recipe={recipe}
                  onOpen={() => navigate(`recipe/${recipe.id}`)}
                  onToggleFavorite={() => void toggleFavorite(recipe)}
                />
              ))}
            </div>
            {recipes.length < total && (
              <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 14 }}>
                <Knopf onClick={() => void load(recipes.length)} disabled={loadingMore}>
                  {loadingMore ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Plus size={16} aria-hidden />}
                  Mehr laden ({total - recipes.length})
                </Knopf>
              </div>
            )}
          </>
        )}
      </Abschnitt>

      {showNew && <NewRecipeModal onClose={() => setShowNew(false)} onCreated={() => void load(0)} />}
    </div>
  );
}

/** Eine Gruppe im Filterfeld: Beschriftung, darunter die Pillen. */
function Filtergruppe({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <span className="k-label">{label}</span>
      <div className="k-reihe">{children}</div>
    </div>
  );
}

/** Karte der Sammlung: Bild, Titel, Zeit, Tags. Untereinander am Handy, ab 768 px zweispaltig. */
function RezeptKarte({
  recipe,
  onOpen,
  onToggleFavorite,
}: {
  recipe: Recipe;
  onOpen: () => void;
  onToggleFavorite: () => void;
}) {
  const minuten = recipe.totalMinutes ?? recipe.prepMinutes;
  return (
    <Karte variante="hebbar" style={{ padding: 0, overflow: 'hidden', display: 'grid', alignContent: 'start' }}>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        onClick={onOpen}
        style={{
          display: 'block',
          width: '100%',
          padding: 0,
          border: 0,
          background:
            'linear-gradient(140deg, color-mix(in srgb, var(--accent) 14%, var(--surface-2)), var(--surface-2))',
          aspectRatio: '16 / 9',
          overflow: 'hidden',
          cursor: 'pointer',
        }}
      >
        {recipe.imageUrl ? (
          <img
            src={recipe.imageUrl}
            alt=""
            loading="lazy"
            style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <span aria-hidden style={{ display: 'grid', placeItems: 'center', height: '100%', color: 'var(--placeholder)' }}>
            <ChefHat size={32} strokeWidth={1.5} />
          </span>
        )}
      </button>

      <div style={{ padding: 16, display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
          <button
            type="button"
            onClick={onOpen}
            style={{
              flex: 1,
              minWidth: 0,
              padding: '0 0 4px',
              border: 0,
              background: 'none',
              color: 'var(--ink)',
              font: 'inherit',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <span style={{ display: 'block', fontSize: 15.5, fontWeight: 640, letterSpacing: '-0.022em', lineHeight: 1.3 }}>
              {recipe.title}
            </span>
            {recipe.description && (
              <span
                style={{
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                  marginTop: 3,
                  fontSize: 12.5,
                  color: 'var(--muted)',
                }}
              >
                {recipe.description}
              </span>
            )}
          </button>
          <Knopf
            variante="still"
            kreis
            aria-label={recipe.favorite ? 'Favorit entfernen' : 'Als Favorit speichern'}
            aria-pressed={recipe.favorite}
            onClick={onToggleFavorite}
          >
            <Heart
              size={17}
              aria-hidden
              style={recipe.favorite ? { fill: 'var(--accent)', color: 'var(--accent)' } : undefined}
            />
          </Knopf>
        </div>

        <div className="k-reihe" style={{ gap: 5 }}>
          {minuten != null && (
            <Badge>
              <Clock size={11} aria-hidden /> {minuten} min
            </Badge>
          )}
          {recipe.rating != null && (
            <Badge ton="warn">
              <Star size={11} aria-hidden /> {recipe.rating.toFixed(1)}
            </Badge>
          )}
          <Badge>{recipe.servings} Port.</Badge>
          {recipe.nutrition?.kcal != null && <Badge>{Math.round(recipe.nutrition.kcal)} kcal</Badge>}
          {recipe.source === 'ai' && (
            <Badge ton="akzent">
              <Sparkles size={11} aria-hidden /> KI
            </Badge>
          )}
        </div>

        {(recipe.tags.length > 0 || recipe.authorName) && (
          <div className="k-reihe" style={{ gap: 5, justifyContent: 'space-between' }}>
            <div className="k-reihe" style={{ gap: 5 }}>
              {recipe.tags.slice(0, 3).map((tag) => (
                <Badge key={tag}>{tag}</Badge>
              ))}
            </div>
            {recipe.authorName && (
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>von {recipe.authorName.split(' ')[0]}</span>
            )}
          </div>
        )}
      </div>
    </Karte>
  );
}

/** Ladezustand in Kartenform — gleiche Kanten wie später die echte Karte. */
function RezeptSkelett() {
  return (
    <div className="grid gap-3.5 md:grid-cols-2" aria-busy="true">
      {Array.from({ length: 4 }, (_, i) => (
        <Karte key={i} style={{ padding: 0, overflow: 'hidden' }}>
          <Skelett hoehe={150} radius={0} />
          <div style={{ padding: 16, display: 'grid', gap: 10 }}>
            <Skelett hoehe={17} breite="72%" />
            <Skelett hoehe={12} breite="94%" />
            <div style={{ display: 'flex', gap: 6 }}>
              <Skelett hoehe={22} breite={64} radius={999} />
              <Skelett hoehe={22} breite={54} radius={999} />
              <Skelett hoehe={22} breite={74} radius={999} />
            </div>
          </div>
        </Karte>
      ))}
    </div>
  );
}

function NewRecipeModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { activeHousehold, settings } = useAuth();
  const [tab, setTab] = useState<'ai' | 'manual' | 'scan'>('ai');
  type ScanItem = { barcode: string; name: string; brand: string; grams: number; kcal: number | null; protein: number | null; carbs: number | null; fat: number | null };
  const [items, setItems] = useState<ScanItem[]>([]);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanCode, setScanCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanTitle, setScanTitle] = useState('');
  const [scanNote, setScanNote] = useState('');
  const [scanServings, setScanServings] = useState(settings.defaultServings);
  const [idea, setIdea] = useState('');
  const [servings, setServings] = useState(settings.defaultServings);
  const [constraints, setConstraints] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    if (idea.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ recipe: Recipe }>('/ai/recipe', {
        method: 'POST',
        body: {
          householdId: activeHousehold?.id,
          idea,
          servings,
          constraints,
          save: 'favorite',
        },
      });
      onClose();
      onCreated();
      if (data.recipe?.id) navigate(`recipe/${data.recipe.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das Rezept konnte nicht erstellt werden.');
      setBusy(false);
    }
  };

  const scanTotals = items.reduce(
    (acc, item) => {
      const factor = item.grams / 100;
      return {
        kcal: acc.kcal + (item.kcal ?? 0) * factor,
        protein: acc.protein + (item.protein ?? 0) * factor,
        carbs: acc.carbs + (item.carbs ?? 0) * factor,
        fat: acc.fat + (item.fat ?? 0) * factor,
      };
    },
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );

  async function addByBarcode(code: string) {
    setScanning(true);
    setError(null);
    try {
      const hit = await api<{
        barcode: string;
        name: string;
        brand: string;
        kcal: number | null;
        protein: number | null;
        carbs: number | null;
        fat: number | null;
      }>(`/food/barcode/${code}`);
      setScanTitle((prev) => prev || hit.name);
      setItems((prev) => [
        ...prev,
        {
          barcode: hit.barcode || code,
          name: hit.name,
          brand: hit.brand,
          grams: 100,
          kcal: hit.kcal,
          protein: hit.protein,
          carbs: hit.carbs,
          fat: hit.fat,
        },
      ]);
    } catch {
      setError(`Kein Produkt zu ${code} gefunden.`);
    } finally {
      setScanning(false);
    }
  }

  async function createFromScan() {
    if (!items.length) return;
    setBusy(true);
    setError(null);
    try {
      const title = scanTitle.trim() || items[0].name;
      const steps = [scanNote.trim() || 'Alle Zutaten nach Wunsch zubereiten und zusammenstellen.'];
      const data = await api<{ recipe: Recipe }>('/recipes', {
        method: 'POST',
        body: {
          householdId: activeHousehold?.id,
          title,
          description: 'Per Barcode erfasst',
          servings: scanServings,
          prepMinutes: 10,
          totalMinutes: 20,
          difficulty: 'leicht',
          tags: ['spontan'],
          ingredients: items.map((item) => ({
            name: item.brand && !item.name.toLowerCase().includes(item.brand.toLowerCase())
              ? `${item.name} (${item.brand})`
              : item.name,
            amount: item.grams,
            unit: 'g',
          })),
          steps,
          nutrition: {
            kcal: Math.round(scanTotals.kcal / scanServings),
            protein: Math.round((scanTotals.protein / scanServings) * 10) / 10,
            carbs: Math.round((scanTotals.carbs / scanServings) * 10) / 10,
            fat: Math.round((scanTotals.fat / scanServings) * 10) / 10,
          },
        },
      });
      onClose();
      onCreated();
      if (data.recipe?.id) navigate(`recipe/${data.recipe.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Rezept konnte nicht angelegt werden.');
      setBusy(false);
    }
  }

  const scanCodeUebernehmen = () => {
    const code = scanCode.replace(/[^0-9]/g, '');
    if (code.length >= 6) {
      void addByBarcode(code);
      setScanCode('');
    }
  };

  const arten: { wert: 'ai' | 'scan' | 'manual'; label: ReactNode }[] = [
    { wert: 'ai', label: 'KI-Idee' },
    { wert: 'scan', label: 'Barcode' },
    { wert: 'manual', label: 'Selbst schreiben' },
  ];

  return (
    <Modal title="Neues Rezept" subtitle="KI-Idee, Barcode oder selbst schreiben" onClose={onClose}>
      <div style={{ display: 'grid', gap: 14 }}>
        <Segment label="Art des Anlegens" wert={tab} onChange={setTab} optionen={arten} />

        {tab === 'ai' ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <label className="k-feld" htmlFor="ki-idee">
              <span className="k-label">Wonach ist dir?</span>
              <textarea
                id="ki-idee"
                className="k-eingabe"
                rows={3}
                style={{ minHeight: 96, paddingTop: 10, paddingBottom: 10, lineHeight: 1.5, resize: 'vertical' }}
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="z. B. cremige Pasta mit Spinat und Zitrone, vegetarisch"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Feld
                label="Portionen"
                type="number"
                min={1}
                max={12}
                value={servings}
                onChange={(e) => setServings(Number(e.target.value))}
              />
              <Feld
                label="Zusatz-Vorgaben"
                value={constraints}
                onChange={(e) => setConstraints(e.target.value)}
                placeholder="ohne Nüsse, scharf"
              />
            </div>
            <AiDefaultsHint settings={settings} />
            <Knopf variante="voll" onClick={() => void generate()} disabled={busy || idea.trim().length < 3}>
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Sparkles size={16} aria-hidden />}
              {busy ? 'Rezept wird geschrieben …' : 'Erstellen und zu Favoriten'}
            </Knopf>
            {error && <Fehlerzeile text={error} />}
          </div>
        ) : tab === 'scan' ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--muted)' }}>
              Barcode scannen, Gramm festlegen, fertig: Die gescannten Produkte werden zu einem Rezept mit geschätzten
              Nährwerten.
            </p>

            <Knopf variante="voll" onClick={() => setScanOpen(true)} disabled={scanning}>
              {scanning ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <ScanBarcode size={16} aria-hidden />}
              {scanning ? 'Produkt wird gesucht …' : 'Produkt scannen'}
            </Knopf>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                className="k-eingabe"
                style={{ flex: 1, minWidth: 0 }}
                value={scanCode}
                onChange={(e) => setScanCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    scanCodeUebernehmen();
                  }
                }}
                placeholder="oder Barcode eintippen"
                inputMode="numeric"
                aria-label="Barcode eintippen"
              />
              <Knopf variante="rand" onClick={scanCodeUebernehmen}>
                Hinzufügen
              </Knopf>
            </div>

            {items.length === 0 ? (
              <Karte variante="flach">
                <p style={{ margin: 0, textAlign: 'center', fontSize: 13.5, color: 'var(--muted)' }}>
                  Noch kein Produkt erfasst.
                </p>
              </Karte>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {items.map((item, index) => (
                  <Karte key={item.barcode + index} variante="flach" style={{ padding: 12 }}>
                    <div style={{ display: 'grid', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <p
                            style={{
                              margin: 0,
                              fontSize: 13.5,
                              fontWeight: 600,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {item.name}
                          </p>
                          <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                            {item.brand || 'ohne Marke'} · {item.kcal ?? '—'} kcal / 100 g
                          </p>
                        </div>
                        <Knopf
                          variante="still"
                          kreis
                          aria-label={`${item.name} entfernen`}
                          onClick={() => setItems(items.filter((_, i) => i !== index))}
                        >
                          <Trash2 size={16} aria-hidden />
                        </Knopf>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input
                          type="number"
                          min={1}
                          value={item.grams}
                          aria-label={`Gramm für ${item.name}`}
                          onChange={(e) => {
                            const grams = Math.max(1, Number(e.target.value) || 1);
                            setItems(items.map((it, i) => (i === index ? { ...it, grams } : it)));
                          }}
                          className="k-eingabe k-num"
                          style={{ width: 88, minHeight: 44, padding: '0 8px', textAlign: 'center' }}
                        />
                        <span style={{ fontSize: 12, color: 'var(--muted)' }}>g</span>
                        <span className="k-num" style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--muted)' }}>
                          {Math.round(((item.kcal ?? 0) * item.grams) / 100)} kcal
                        </span>
                      </div>
                    </div>
                  </Karte>
                ))}
              </div>
            )}

            {items.length > 0 && (
              <div style={{ display: 'grid', gap: 12, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
                <Feld
                  label="Name des Gerichts"
                  value={scanTitle}
                  onChange={(e) => setScanTitle(e.target.value)}
                  placeholder={items[0]?.name ?? 'z. B. Spontanes Abendessen'}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Feld
                    label="Portionen"
                    type="number"
                    min={1}
                    max={12}
                    value={scanServings}
                    onChange={(e) => setScanServings(Math.max(1, Number(e.target.value) || 1))}
                  />
                  <div style={{ display: 'grid', gap: 6 }}>
                    <span className="k-label">Nährwerte pro Portion</span>
                    <p
                      style={{
                        margin: 0,
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--surface-2)',
                        padding: '10px 14px',
                        fontSize: 13,
                        color: 'var(--muted)',
                      }}
                    >
                      <span className="k-num">{Math.round(scanTotals.kcal / scanServings)} kcal</span> ·{' '}
                      <span className="k-num">
                        {Math.round((scanTotals.protein / scanServings) * 10) / 10} g P
                      </span>
                    </p>
                  </div>
                </div>
                <label className="k-feld" htmlFor="scan-notiz">
                  <span className="k-label">Notiz / Zubereitung (optional)</span>
                  <textarea
                    id="scan-notiz"
                    className="k-eingabe"
                    rows={2}
                    style={{ minHeight: 72, paddingTop: 10, paddingBottom: 10, lineHeight: 1.5, resize: 'vertical' }}
                    value={scanNote}
                    onChange={(e) => setScanNote(e.target.value)}
                    placeholder="z. B. alles in die Pfanne, 8 Minuten braten"
                  />
                </label>
                <Knopf variante="voll" onClick={() => void createFromScan()} disabled={busy}>
                  {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Plus size={16} aria-hidden />}
                  {busy ? 'Rezept wird angelegt …' : 'Rezept anlegen'}
                </Knopf>
              </div>
            )}

            {error && <Fehlerzeile text={error} />}

            {scanOpen && (
              <BarcodeScanner
                onClose={() => setScanOpen(false)}
                onDetected={(code) => {
                  setScanOpen(false);
                  void addByBarcode(code);
                }}
              />
            )}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 14 }}>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--muted)' }}>
              Du landest im Editor und trägst Titel, Zutaten, Schritte und Nährwerte selbst ein. Das Rezept wird für alle
              sichtbar.
            </p>
            <Knopf
              variante="voll"
              onClick={() => {
                onClose();
                navigate('recipe/new');
              }}
            >
              <Plus size={16} aria-hidden /> Leeres Rezept anlegen
            </Knopf>
          </div>
        )}
      </div>
    </Modal>
  );
}

function Fehlerzeile({ text }: { text: string }) {
  return (
    <p
      style={{
        margin: 0,
        borderRadius: 'var(--radius-sm)',
        background: 'var(--danger-soft)',
        padding: '10px 14px',
        fontSize: 13.5,
        fontWeight: 600,
        color: 'var(--danger)',
      }}
      role="alert"
    >
      {text}
    </p>
  );
}

function AiDefaultsHint({ settings }: { settings: UserSettings }) {
  const parts = [
    settings.diets.length > 0 && `Ernährungsform: ${settings.diets.join(', ')}`,
    settings.allergies.length > 0 && `Allergien: ${settings.allergies.join(', ')}`,
    settings.cuisines.length > 0 && `Küche: ${settings.cuisines.join(', ')}`,
    settings.maxMinutes && `max. ${settings.maxMinutes} min`,
    settings.kcalTarget && `${settings.kcalTarget} kcal`,
  ].filter(Boolean) as string[];
  if (!parts.length) {
    return (
      <p style={{ display: 'flex', alignItems: 'center', gap: 6, margin: 0, fontSize: 11.5, color: 'var(--muted)' }}>
        <Star size={12} aria-hidden /> Eigene Vorgaben (Diät, Allergien, Kalorien) lassen sich im Profil hinterlegen.
      </p>
    );
  }
  return (
    <p style={{ margin: 0, fontSize: 11.5, color: 'var(--muted)' }}>Aus deinen Einstellungen: {parts.join(' · ')}</p>
  );
}
