import { useState, useEffect, useMemo } from 'react'
import { supabase } from './supabaseClient'

const KINOPOISK_API_KEY = 'e3502776-7765-44e0-9acc-01c2cd99a9da'
const KP_BASE = 'https://kinopoiskapiunofficial.tech/api'

const STATUS_COLORS = {
  want_to_watch: '#3b82f6', watching: '#f59e0b', watched: '#10b981',
  dropped: '#ef4444', plan_to_rewatch: '#8b5cf6',
}
const STATUS_LABELS = {
  want_to_watch: 'Хочу посмотреть', watching: 'Смотрю', watched: 'Посмотрел',
  dropped: 'Бросил', plan_to_rewatch: 'Пересмотреть',
}
const TYPE_LABELS = {
  movie: 'Фильм', tvSeries: 'Сериал', animation: 'Мультфильм',
  miniSeries: 'Мини-сериал', documentary: 'Документальный',
}

const cardStyle = {
  background: 'white', borderRadius: '16px', padding: '16px',
  boxShadow: '0 2px 8px rgba(0,0,0,0.06)', border: '1px solid #f0f0f0',
}
const btnPrimary = {
  padding: '10px 18px', background: 'linear-gradient(135deg, #3b82f6, #2563eb)',
  color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer',
  fontWeight: '600', fontSize: '14px',
}
const btnSuccess = {
  padding: '8px 14px', background: 'linear-gradient(135deg, #10b981, #059669)',
  color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer',
  fontWeight: '600', fontSize: '13px',
}
const btnDanger = {
  padding: '12px', background: 'linear-gradient(135deg, #ef4444, #dc2626)',
  color: 'white', border: 'none', borderRadius: '12px', cursor: 'pointer',
  fontWeight: '600', fontSize: '15px', width: '100%',
}
const btnGhost = {
  padding: '8px 14px', background: '#f3f4f6', color: '#374151',
  border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '600', fontSize: '13px',
}
const inputStyle = {
  padding: '12px 16px', fontSize: '15px', borderRadius: '12px',
  border: '1px solid #e5e7eb', background: 'white', outline: 'none',
  fontFamily: 'Inter, system-ui', width: '100%', boxSizing: 'border-box',
}

const detectContentType = (apiType, genres) => {
  const genreText = (genres || []).join(' ').toLowerCase()
  const isAnimation = genreText.includes('мультфильм') || genreText.includes('animation')
  if (apiType === 'TV_SERIES') return 'tvSeries'
  if (apiType === 'ANIMATED_SERIES') return 'animation'
  if (apiType === 'ANIMATION') return 'animation'
  if (isAnimation) return 'animation'
  if (apiType === 'MINI_SERIES') return 'miniSeries'
  if (apiType === 'DOCUMENTARY') return 'documentary'
  return 'movie'
}

// Поле "Кто рекомендовал" с выпадающим списком (вместо datalist)
function RecommenderInput({ value, onChange, options, placeholder, onEnter }) {
  const [open, setOpen] = useState(false)

  const filtered = options.filter(o => o.toLowerCase().includes(value.toLowerCase()))
  // Если после фильтрации остался только тот же вариант (или пусто) — показываем все
  const list = (filtered.length === 0 || (filtered.length === 1 && filtered[0] === value)) ? options : filtered

  return (
    <div style={{ position: 'relative' }}>
      <input
        type="text"
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 200)}
        onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) onEnter() }}
        placeholder={placeholder}
        style={inputStyle}
      />
      {open && options.length > 0 && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '4px',
          background: 'white', border: '1px solid #e5e7eb', borderRadius: '10px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.12)', zIndex: 20,
          maxHeight: '180px', overflowY: 'auto'
        }}>
          {list.map(o => (
            <div key={o}
              onMouseDown={(e) => { e.preventDefault(); onChange(o); setOpen(false) }}
              style={{
                padding: '10px 14px', cursor: 'pointer', fontSize: '14px', color: '#1e293b',
                background: o === value ? '#eff6ff' : 'white',
                fontWeight: o === value ? '600' : '500',
                borderBottom: '1px solid #f1f5f9'
              }}>
              {o}
            </div>
          ))}
          {list.length === 0 && value.trim() && (
            <div style={{ padding: '10px 14px', color: '#64748b', fontSize: '13px' }}>
              Новое значение: <strong style={{ color: '#1e293b' }}>{value}</strong>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function App() {
  const [tab, setTab] = useState('search')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [collection, setCollection] = useState([])
  const [filterStatus, setFilterStatus] = useState('all')
  const [filterType, setFilterType] = useState('all')
  const [selected, setSelected] = useState(null)
  const [searchMovieDetails, setSearchMovieDetails] = useState(null)
  const [manualForm, setManualForm] = useState(null)
  const [pendingMovie, setPendingMovie] = useState(null)
  const [pendingRecommender, setPendingRecommender] = useState('')

  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('fm_user') || 'Гриша'
    if (saved === 'Я') return 'Гриша'
    if (saved === 'Жена') return 'Аня'
    return saved
  })
  const [customName, setCustomName] = useState('')
  const [showCustom, setShowCustom] = useState(false)

  useEffect(() => { localStorage.setItem('fm_user', user) }, [user])

  const loadCollection = async () => {
    const { data, error } = await supabase
      .from('movies').select('*').order('added_at', { ascending: false })
    if (error) setMessage('Ошибка: ' + error.message)
    else setCollection(data || [])
  }

  useEffect(() => { loadCollection() }, [])

  const addedIds = new Set(collection.map(m => m.kinopoisk_id))

  const recommendersList = useMemo(() => {
    const set = new Set()
    collection.forEach(m => {
      if (m.recommended_by) set.add(m.recommended_by)
      if (m.added_by) set.add(m.added_by)
    })
    return Array.from(set).sort()
  }, [collection])

  const searchMovies = async () => {
    if (!query) return
    setLoading(true); setMessage('')
    try {
      const r = await fetch(
        `${KP_BASE}/v2.2/films?keyword=${encodeURIComponent(query)}`,
        { headers: { 'X-API-KEY': KINOPOISK_API_KEY, 'Content-Type': 'application/json' } })
      const d = await r.json()
      setResults(d.items || [])
    } catch { setMessage('Ошибка поиска') }
    setLoading(false)
  }

  const openSearchMovieDetails = async (movie) => {
    try {
      const resp = await fetch(`${KP_BASE}/v2.2/films/${movie.kinopoiskId}`,
        { headers: { 'X-API-KEY': KINOPOISK_API_KEY } })
      const detail = await resp.json()
      setSearchMovieDetails({ ...movie, detail })
    } catch (e) {
      setMessage('Ошибка загрузки деталей')
    }
  }

  const openExisting = async (id) => {
    let movie = collection.find(m => m.kinopoisk_id === id)
    if (!movie) {
      const { data } = await supabase.from('movies').select('*').eq('kinopoisk_id', id).maybeSingle()
      movie = data
    }
    if (movie) { setSelected(movie); setMessage('') }
  }

  const requestAdd = (movie, fromSearch = false) => {
    if (addedIds.has(movie.kinopoiskId)) {
      openExisting(movie.kinopoiskId)
      setSearchMovieDetails(null)
      return
    }
    setPendingRecommender('')
    setPendingMovie({ movie, fromSearch })
  }

  const confirmAdd = async (recommendedBy) => {
    if (!pendingMovie) return
    const { movie, fromSearch } = pendingMovie
    try {
      const detail = fromSearch && movie.detail
        ? movie.detail
        : await (await fetch(`${KP_BASE}/v2.2/films/${movie.kinopoiskId}`,
          { headers: { 'X-API-KEY': KINOPOISK_API_KEY } })).json()

      const contentType = detectContentType(detail.type, detail.genres?.map(g => g.genre))

      const { error } = await supabase.from('movies').insert([{
        kinopoisk_id: movie.kinopoiskId,
        title: movie.nameRu || movie.nameEn,
        original_title: movie.nameEn || movie.nameRu,
        year: movie.year, poster_url: detail.posterUrl,
        overview: detail.description || 'Описание отсутствует',
        genres: detail.genres?.map(g => g.genre) || [],
        added_by: user,
        recommended_by: recommendedBy || null,
        rating_kinopoisk: detail.ratingKinopoisk, rating_imdb: detail.ratingImdb,
        runtime: detail.filmLength,
        countries: detail.countries?.map(c => c.country) || [],
        content_type: contentType,
        watch_status: 'want_to_watch'
      }])
      if (error) {
        if (error.code === '23505') { setMessage('Уже в базе'); openExisting(movie.kinopoiskId) }
        else setMessage('Ошибка: ' + error.message)
      } else {
        setMessage(`✅ Добавлено: ${movie.nameRu || movie.nameEn}`)
        loadCollection()
      }
    } catch (e) { setMessage('Ошибка: ' + e.message) }
    setPendingMovie(null)
    setSearchMovieDetails(null)
  }

  const addManualMovie = async (data) => {
    try {
      const { error } = await supabase.from('movies').insert([{
        title: data.title,
        original_title: data.original_title || data.title,
        year: data.year ? parseInt(data.year) : null,
        poster_url: data.poster_url || '',
        overview: data.overview || 'Описание отсутствует',
        genres: data.genres ? data.genres.split(',').map(g => g.trim()).filter(Boolean) : [],
        added_by: user,
        recommended_by: data.recommended_by || null,
        content_type: data.content_type || 'movie',
        watch_status: 'want_to_watch'
      }])
      if (error) {
        setMessage('Ошибка: ' + error.message)
      } else {
        setMessage(`✅ Добавлено: ${data.title}`)
        loadCollection()
        setManualForm(null)
      }
    } catch (e) { setMessage('Ошибка: ' + e.message) }
  }

  const saveMovie = async (changes) => {
    const { error } = await supabase.from('movies').update(changes).eq('id', selected.id)
    if (error) { setMessage('Не сохранено: ' + error.message); return }
    setSelected({ ...selected, ...changes })
    setCollection(prev => prev.map(m => m.id === selected.id ? { ...m, ...changes } : m))
    setMessage('💾 Сохранено')
    setTimeout(() => setMessage(''), 1500)
    setSelected(null)
  }

  const deleteMovie = async (movieId) => {
    if (!confirm('Удалить фильм из базы?')) return
    const { error } = await supabase.from('movies').delete().eq('id', movieId)
    if (error) { setMessage('Ошибка удаления: ' + error.message); return }
    setCollection(prev => prev.filter(m => m.id !== movieId))
    setSelected(null)
    setMessage('🗑 Удалено')
    setTimeout(() => setMessage(''), 1500)
  }

  const filtered = useMemo(() => {
    const base = collection.filter(m =>
      (filterStatus === 'all' || m.watch_status === filterStatus) &&
      (filterType === 'all' || m.content_type === filterType)
    )
    return base.sort((a, b) => {
      const aWatched = a.watch_status === 'watched'
      const bWatched = b.watch_status === 'watched'
      if (aWatched && !bWatched) return 1
      if (!aWatched && bWatched) return -1
      const aDate = aWatched ? a.watched_at : a.added_at
      const bDate = bWatched ? b.watched_at : b.added_at
      return new Date(bDate || 0) - new Date(aDate || 0)
    })
  }, [collection, filterStatus, filterType])

  const formatDate = (d) => {
    if (!d) return '—'
    return new Date(d).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
  }

  const onUserChange = (val) => {
    if (val === 'custom') { setShowCustom(true) }
    else { setShowCustom(false); setUser(val) }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(180deg, #f8fafc 0%, #eef2f7 100%)', fontFamily: 'Inter, system-ui, sans-serif', padding: '24px 16px' }}>
      <div style={{ maxWidth: '640px', margin: '0 auto' }}>

        <h1 style={{
          textAlign: 'center',
          fontSize: 'clamp(20px, 6vw, 32px)',
          fontWeight: '800',
          margin: '0 0 16px 0',
          color: '#1e293b',
          letterSpacing: '-0.5px',
          lineHeight: '1.2',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          flexWrap: 'wrap'
        }}>
          <span style={{ fontSize: '0.9em' }}>🎬</span>
          <span>Семейный кинотрекер</span>
        </h1>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px', background: 'white', padding: '10px 14px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
          <span style={{ fontSize: '14px', color: '#64748b', fontWeight: '600' }}>👤 Кто вы:</span>
          <select value={user === 'Гриша' || user === 'Аня' ? user : 'custom'} onChange={(e) => onUserChange(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #e5e7eb', fontFamily: 'Inter, system-ui', fontSize: '14px', fontWeight: '600', color: '#1e293b' }}>
            <option value="Гриша">Гриша</option>
            <option value="Аня">Аня</option>
            <option value="custom">Другой…</option>
          </select>
          {showCustom && (
            <div style={{ display: 'flex', gap: '6px', flex: 1 }}>
              <input type="text" value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Имя"
                style={{ ...inputStyle, padding: '8px 12px', fontSize: '14px' }} />
              <button onClick={() => { if (customName.trim()) { setUser(customName.trim()); setShowCustom(false); setCustomName('') } }}
                style={btnPrimary}>ОК</button>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '24px', background: 'white', padding: '6px', borderRadius: '14px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
          {[
            { id: 'search', label: '🔍 Поиск' },
            { id: 'collection', label: `📚 Коллекция (${collection.length})` },
          ].map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              style={{ flex: 1, padding: '12px 8px', borderRadius: '10px', border: 'none', cursor: 'pointer',
                background: tab === t.id ? 'linear-gradient(135deg, #3b82f6, #2563eb)' : 'transparent',
                color: tab === t.id ? 'white' : '#64748b',
                fontWeight: tab === t.id ? '600' : '500', fontSize: '14px',
                transition: 'all 0.2s', fontFamily: 'Inter, system-ui' }}>
              {t.label}
            </button>
          ))}
        </div>

        {message && <div style={{ padding: '12px 16px', background: '#ecfdf5', color: '#065f46', borderRadius: '12px', marginBottom: '16px', fontWeight: '500', border: '1px solid #a7f3d0' }}>{message}</div>}

        {tab === 'search' && (
          <>
            <div style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
              <input type="text" placeholder="Название фильма..." value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && searchMovies()}
                style={{ ...inputStyle, flex: 1 }} />
              <button onClick={searchMovies} style={btnPrimary}>Найти</button>
            </div>
            <button onClick={() => setManualForm({ title: '', year: '', overview: '', poster_url: '', genres: '', content_type: 'movie', recommended_by: '' })}
              style={{ ...btnGhost, width: '100%', marginBottom: '24px', background: 'linear-gradient(135deg, #f59e0b, #d97706)', color: 'white' }}>
              ➕ Добавить фильм вручную
            </button>
            {loading && <p style={{ textAlign: 'center', color: '#64748b' }}>Загрузка...</p>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {results.map((movie) => {
                const isAdded = addedIds.has(movie.kinopoiskId)
                return (
                  <div key={movie.kinopoiskId} style={{ ...cardStyle, display: 'flex', gap: '16px', opacity: isAdded ? 0.75 : 1 }}>
                    <img src={movie.posterUrlPreview} alt=""
                      onClick={() => !isAdded && openSearchMovieDetails(movie)}
                      style={{ width: '80px', height: '120px', objectFit: 'cover', borderRadius: '10px', flexShrink: 0, cursor: isAdded ? 'default' : 'pointer' }} />
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div>
                        <h3 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: '700', color: '#1e293b', cursor: isAdded ? 'default' : 'pointer' }}
                          onClick={() => !isAdded && openSearchMovieDetails(movie)}>
                          {movie.nameRu || movie.nameEn}
                        </h3>
                        <p style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>{movie.year} • {movie.ratingKinopoisk ? `КП: ${movie.ratingKinopoisk}` : '—'}</p>
                      </div>
                      {isAdded ? (
                        <button onClick={() => openExisting(movie.kinopoiskId)} style={btnGhost}>✓ В базе</button>
                      ) : (
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button onClick={() => openSearchMovieDetails(movie)} style={btnGhost}>Подробнее</button>
                          <button onClick={() => requestAdd(movie)} style={btnSuccess}>+ Добавить</button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}

        {tab === 'collection' && (
          <>
            <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
              <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} style={{ ...inputStyle, flex: 1, cursor: 'pointer' }}>
                <option value="all">Все статусы</option>
                {Object.keys(STATUS_LABELS).map(k => <option key={k} value={k}>{STATUS_LABELS[k]}</option>)}
              </select>
              <select value={filterType} onChange={(e) => setFilterType(e.target.value)} style={{ ...inputStyle, flex: 1, cursor: 'pointer' }}>
                <option value="all">Все типы</option>
                {Object.keys(TYPE_LABELS).map(k => <option key={k} value={k}>{TYPE_LABELS[k]}</option>)}
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {filtered.length === 0 && <p style={{ textAlign: 'center', color: '#94a3b8', padding: '40px 0' }}>Ничего не найдено.</p>}
              {filtered.map((movie) => (
                <div key={movie.id} style={cardStyle}>
                  <div style={{ display: 'flex', gap: '16px' }}>
                    <img src={movie.poster_url} alt="" onClick={() => setSelected(movie)}
                      style={{ width: '80px', height: '120px', objectFit: 'cover', borderRadius: '10px', cursor: 'pointer', flexShrink: 0 }} />
                    <div style={{ flex: 1 }}>
                      <h3 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: '700', color: '#1e293b', cursor: 'pointer' }} onClick={() => setSelected(movie)}>
                        {movie.title}
                      </h3>
                      <p style={{ margin: '0 0 8px 0', color: '#64748b', fontSize: '14px' }}>{movie.year} • {TYPE_LABELS[movie.content_type] || movie.content_type}</p>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ padding: '4px 10px', borderRadius: '20px', fontSize: '12px', color: 'white', background: STATUS_COLORS[movie.watch_status] || '#888', fontWeight: '600' }}>
                          {STATUS_LABELS[movie.watch_status]}
                        </span>
                        {movie.rating && <span style={{ color: '#10b981', fontWeight: '700', fontSize: '14px' }}>⭐ {movie.rating}/10</span>}
                      </div>
                      <p style={{ margin: '6px 0 0 0', fontSize: '11px', color: '#94a3b8' }}>
                        📅 Добавлен: {formatDate(movie.added_at)} • 👤 {movie.added_by}
                        {movie.recommended_by && ` • 💬 ${movie.recommended_by}`}
                        {movie.watch_status === 'watched' && movie.watched_at && ` • 👁 Посмотрен: ${formatDate(movie.watched_at)}`}
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                    <button onClick={() => setSelected(movie)} style={{ ...btnPrimary, flex: 1 }}>Открыть</button>
                    <button onClick={() => deleteMovie(movie.id)} style={{ ...btnDanger, width: 'auto', padding: '8px 14px' }}>🗑</button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {selected && <MovieDetail movie={selected} recommendersList={recommendersList} onClose={() => setSelected(null)} onSave={saveMovie} onDelete={() => deleteMovie(selected.id)} />}

        {searchMovieDetails && (
          <div onClick={() => setSearchMovieDetails(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '16px' }}>
            <div onClick={(e) => e.stopPropagation()} style={{ background: 'white', borderRadius: '20px', maxWidth: '520px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '24px', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
              <div style={{ display: 'flex', gap: '16px', marginBottom: '20px' }}>
                <img src={searchMovieDetails.posterUrlPreview} alt="" style={{ width: '110px', height: '165px', objectFit: 'cover', borderRadius: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }} />
                <div>
                  <h2 style={{ margin: '0 0 6px 0', fontSize: '22px', fontWeight: '800', color: '#1e293b' }}>{searchMovieDetails.nameRu || searchMovieDetails.nameEn}</h2>
                  <p style={{ margin: '0 0 6px 0', color: '#64748b', fontSize: '14px' }}>{searchMovieDetails.year} • {searchMovieDetails.type === 'TV_SERIES' ? 'Сериал' : 'Фильм'}</p>
                  {searchMovieDetails.ratingKinopoisk && <p style={{ margin: 0, color: '#f59e0b', fontWeight: '600', fontSize: '14px' }}>КП: {searchMovieDetails.ratingKinopoisk}</p>}
                </div>
              </div>
              {searchMovieDetails.detail?.description && (
                <>
                  <h4 style={{ fontSize: '14px', fontWeight: '700', color: '#1e293b', margin: '0 0 6px 0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>О фильме</h4>
                  <p style={{ color: '#475569', lineHeight: '1.6', marginBottom: '16px' }}>{searchMovieDetails.detail.description}</p>
                </>
              )}
              {searchMovieDetails.detail?.genres?.length > 0 && (
                <p style={{ color: '#3b82f6', fontSize: '13px', fontWeight: '600', marginBottom: '16px' }}>
                  {searchMovieDetails.detail.genres.map(g => g.genre).join(' • ')}
                </p>
              )}
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => requestAdd(searchMovieDetails, true)} style={{ ...btnSuccess, flex: 1, padding: '12px', fontSize: '16px' }}>
                  + Добавить в базу
                </button>
                <button onClick={() => setSearchMovieDetails(null)} style={btnGhost}>Закрыть</button>
              </div>
            </div>
          </div>
        )}

        {pendingMovie && (
          <div onClick={() => setPendingMovie(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '16px' }}>
            <div onClick={(e) => e.stopPropagation()} style={{ background: 'white', borderRadius: '20px', maxWidth: '420px', width: '100%', padding: '24px', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
              <h3 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: '800', color: '#1e293b' }}>Кто порекомендовал?</h3>
              <p style={{ margin: '0 0 16px 0', color: '#64748b', fontSize: '14px' }}>
                {pendingMovie.movie.nameRu || pendingMovie.movie.nameEn}
              </p>
              <RecommenderInput
                value={pendingRecommender}
                onChange={setPendingRecommender}
                options={recommendersList}
                placeholder="Например: Телегин, Аня..."
                onEnter={() => confirmAdd(pendingRecommender)}
              />
              <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                <button onClick={() => confirmAdd(pendingRecommender)} style={{ ...btnSuccess, flex: 1, padding: '12px', fontSize: '15px' }}>
                  ✓ Добавить
                </button>
                <button onClick={() => setPendingMovie(null)} style={btnGhost}>Отмена</button>
              </div>
            </div>
          </div>
        )}

        {manualForm && (
          <div onClick={() => setManualForm(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '16px' }}>
            <div onClick={(e) => e.stopPropagation()} style={{ background: 'white', borderRadius: '20px', maxWidth: '520px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '24px', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
              <h2 style={{ margin: '0 0 20px 0', fontSize: '22px', fontWeight: '800', color: '#1e293b' }}>➕ Добавить фильм вручную</h2>
              <label style={{ display: 'block', marginBottom: '12px' }}>
                <span style={{ fontSize: '13px', fontWeight: '600', color: '#1e293b', display: 'block', marginBottom: '4px' }}>Название *</span>
                <input type="text" value={manualForm.title} onChange={(e) => setManualForm({...manualForm, title: e.target.value})} style={inputStyle} placeholder="Например: Мой фильм" />
              </label>
              <label style={{ display: 'block', marginBottom: '12px' }}>
                <span style={{ fontSize: '13px', fontWeight: '600', color: '#1e293b', display: 'block', marginBottom: '4px' }}>Оригинальное название</span>
                <input type="text" value={manualForm.original_title} onChange={(e) => setManualForm({...manualForm, original_title: e.target.value})} style={inputStyle} />
              </label>
              <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
                <label style={{ flex: 1 }}>
                  <span style={{ fontSize: '13px', fontWeight: '600', color: '#1e293b', display: 'block', marginBottom: '4px' }}>Год</span>
                  <input type="number" value={manualForm.year} onChange={(e) => setManualForm({...manualForm, year: e.target.value})} style={inputStyle} placeholder="2024" />
                </label>
                <label style={{ flex: 1 }}>
                  <span style={{ fontSize: '13px', fontWeight: '600', color: '#1e293b', display: 'block', marginBottom: '4px' }}>Тип</span>
                  <select value={manualForm.content_type} onChange={(e) => setManualForm({...manualForm, content_type: e.target.value})} style={inputStyle}>
                    {Object.keys(TYPE_LABELS).map(k => <option key={k} value={k}>{TYPE_LABELS[k]}</option>)}
                  </select>
                </label>
              </div>
              <label style={{ display: 'block', marginBottom: '12px' }}>
                <span style={{ fontSize: '13px', fontWeight: '600', color: '#1e293b', display: 'block', marginBottom: '4px' }}>URL постера</span>
                <input type="text" value={manualForm.poster_url} onChange={(e) => setManualForm({...manualForm, poster_url: e.target.value})} style={inputStyle} placeholder="https://..." />
              </label>
              <label style={{ display: 'block', marginBottom: '12px' }}>
                <span style={{ fontSize: '13px', fontWeight: '600', color: '#1e293b', display: 'block', marginBottom: '4px' }}>Жанры (через запятую)</span>
                <input type="text" value={manualForm.genres} onChange={(e) => setManualForm({...manualForm, genres: e.target.value})} style={inputStyle} placeholder="драма, комедия" />
              </label>
              <label style={{ display: 'block', marginBottom: '12px' }}>
                <span style={{ fontSize: '13px', fontWeight: '600', color: '#1e293b', display: 'block', marginBottom: '4px' }}>Описание</span>
                <textarea value={manualForm.overview} onChange={(e) => setManualForm({...manualForm, overview: e.target.value})} rows="3" style={inputStyle} placeholder="Краткое описание..." />
              </label>
              <label style={{ display: 'block', marginBottom: '20px' }}>
                <span style={{ fontSize: '13px', fontWeight: '600', color: '#1e293b', display: 'block', marginBottom: '4px' }}>Кто рекомендовал</span>
                <RecommenderInput
                  value={manualForm.recommended_by}
                  onChange={(v) => setManualForm({...manualForm, recommended_by: v})}
                  options={recommendersList}
                  placeholder="Например: Аня, Друг"
                />
              </label>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => { if (!manualForm.title.trim()) { setMessage('Введите название'); return } addManualMovie(manualForm) }} style={{ ...btnSuccess, flex: 1, padding: '12px', fontSize: '15px' }}>
                  💾 Добавить
                </button>
                <button onClick={() => setManualForm(null)} style={{ ...btnGhost, padding: '12px 20px' }}>Отмена</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function MovieDetail({ movie, recommendersList, onClose, onSave, onDelete }) {
  const [rating, setRating] = useState(movie.rating || 0)
  const [comment, setComment] = useState(movie.comment || '')
  const [status, setStatus] = useState(movie.watch_status)
  const [recommendedBy, setRecommendedBy] = useState(movie.recommended_by || '')

  const formatDate = (d) => {
    if (!d) return '—'
    return new Date(d).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '16px' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: 'white', borderRadius: '20px', maxWidth: '520px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '24px', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>

        <div style={{ display: 'flex', gap: '16px', marginBottom: '20px' }}>
          <img src={movie.poster_url} alt="" style={{ width: '110px', height: '165px', objectFit: 'cover', borderRadius: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ margin: '0 0 6px 0', fontSize: '22px', fontWeight: '800', color: '#1e293b' }}>{movie.title}</h2>
            <p style={{ margin: '0 0 6px 0', color: '#64748b', fontSize: '14px' }}>{movie.year} • {TYPE_LABELS[movie.content_type] || movie.content_type}</p>
            {movie.rating_kinopoisk && <p style={{ margin: '0 0 6px 0', color: '#f59e0b', fontWeight: '600', fontSize: '14px' }}>КП: {movie.rating_kinopoisk}{movie.rating_imdb ? ` • IMDb: ${movie.rating_imdb}` : ''}</p>}
            {movie.runtime && <p style={{ margin: '0 0 6px 0', color: '#94a3b8', fontSize: '13px' }}>⏱ {movie.runtime} мин</p>}
            {movie.genres?.length > 0 && (
              <p style={{ margin: 0, color: '#3b82f6', fontSize: '13px', fontWeight: '600' }}>{movie.genres.join(' • ')}</p>
            )}
          </div>
        </div>

        <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '12px', marginBottom: '20px', fontSize: '13px', color: '#64748b' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span>📅 Добавлен:</span>
            <strong style={{ color: '#1e293b' }}>{formatDate(movie.added_at)}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span>👤 Добавил:</span>
            <strong style={{ color: '#1e293b' }}>{movie.added_by}</strong>
          </div>
          {movie.recommended_by && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span>💬 Рекомендовал:</span>
              <strong style={{ color: '#1e293b' }}>{movie.recommended_by}</strong>
            </div>
          )}
          {movie.watch_status === 'watched' && movie.watched_at && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>👁 Посмотрен:</span>
              <strong style={{ color: '#1e293b' }}>{formatDate(movie.watched_at)}</strong>
            </div>
          )}
        </div>

        <h4 style={{ fontSize: '14px', fontWeight: '700', color: '#1e293b', margin: '0 0 6px 0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>О фильме</h4>
        <p style={{ color: '#475569', lineHeight: '1.6', marginBottom: '20px' }}>{movie.overview}</p>

        <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '20px' }}>
          <h4 style={{ fontSize: '14px', fontWeight: '700', color: '#1e293b', margin: '0 0 8px 0' }}>Статус</h4>
          <select value={status} onChange={(e) => setStatus(e.target.value)} style={inputStyle}>
            {Object.keys(STATUS_LABELS).map(k => <option key={k} value={k}>{STATUS_LABELS[k]}</option>)}
          </select>

          <h4 style={{ fontSize: '14px', fontWeight: '700', color: '#1e293b', margin: '16px 0 8px 0' }}>Ваша оценка</h4>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '16px' }}>
            {[1,2,3,4,5,6,7,8,9,10].map(n => (
              <button key={n} onClick={() => setRating(n)}
                style={{
                  width: '36px', height: '36px', borderRadius: '8px', border: 'none', cursor: 'pointer',
                  fontWeight: '700', fontSize: '14px',
                  background: rating === n ? 'linear-gradient(135deg, #10b981, #059669)' : '#f1f5f9',
                  color: rating === n ? 'white' : '#475569',
                  transition: 'all 0.15s'
                }}>
                {n}
              </button>
            ))}
            {rating > 0 && (
              <button onClick={() => setRating(0)}
                style={{ padding: '0 12px', height: '36px', borderRadius: '8px', border: 'none', cursor: 'pointer',
                  background: '#fee2e2', color: '#dc2626', fontWeight: '600', fontSize: '12px' }}>
                ✕
              </button>
            )}
          </div>

          <h4 style={{ fontSize: '14px', fontWeight: '700', color: '#1e293b', margin: '0 0 8px 0' }}>Комментарий</h4>
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Что запомнилось..." rows="3" style={inputStyle} />

          <h4 style={{ fontSize: '14px', fontWeight: '700', color: '#1e293b', margin: '16px 0 8px 0' }}>Кто рекомендовал</h4>
          <RecommenderInput
            value={recommendedBy}
            onChange={setRecommendedBy}
            options={recommendersList}
            placeholder="Например: Аня, Друг"
          />

          <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
            <button onClick={() => onSave({
              rating: rating || null,
              comment,
              watch_status: status,
              recommended_by: recommendedBy || null,
              watched_at: status === 'watched' ? (movie.watched_at || new Date().toISOString()) : movie.watched_at
            })} style={{ ...btnPrimary, flex: 1 }}>
              💾 Сохранить
            </button>
            <button onClick={onDelete} style={{ ...btnDanger, width: 'auto', padding: '12px 18px' }}>🗑</button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default App