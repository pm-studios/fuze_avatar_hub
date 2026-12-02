import { useState, useEffect, useRef } from 'react';
import AvatarCard from './AvatarCard';
import SkeletonCard from './SkeletonCard';
import { fetchAvatars } from '../data/avatars';
import { trackButtonClick, track } from '../utils/mixpanel';
import './AvatarGrid.css';
import { t } from '../i18n';

// Determine environment based on hostname
const isDev = window.location.hostname === 'localhost' ||
              window.location.hostname.includes('dev') ||
              window.location.hostname.includes('127.0.0.1') ||
              window.location.hostname === 'd3cbg89fw3t9m6.cloudfront.net';

// AvatarWeb CDN (에셋: GLB, partsdata.json, masks).
const AVATAR_CDN_BASE = isDev
  ? 'https://d1yc3s10n1140s.cloudfront.net/'
  : 'https://d1ifixnjky3kx.cloudfront.net/';

const API_BASE_URL = isDev
  ? 'https://dev-api.fuzeapp.services'
  : 'https://api.fuzeapp.services';

// localhost 개발 시: oz-avatar-grid.js를 fuze public/ symlink로 로컬 로드 (빠른 iteration).
// 그 외: dev/prod CDN에서 fetch.
const isLocalhost = window.location.hostname === 'localhost' ||
                    window.location.hostname === '127.0.0.1';
const OZ_AVATAR_GRID_SCRIPT_URL = isLocalhost
  ? '/oz-avatar-grid.js'
  : `${AVATAR_CDN_BASE}oz-avatar-grid.js`;

// 모듈 스크립트 1회만 로드
let ozGridScriptLoaded = false;
function ensureOzGridScript() {
  if (ozGridScriptLoaded) return;
  ozGridScriptLoaded = true;
  const script = document.createElement('script');
  script.type = 'module';
  script.src = OZ_AVATAR_GRID_SCRIPT_URL;
  document.head.appendChild(script);
}

const ITEMS_PER_PAGE = 24;

// 정렬 옵션: value = API ordering 값 ('' = 서버 기본 정렬)
const SORT_OPTIONS = [
  { value: '', label: () => t('gallery.sort_default') },
  { value: 'level', label: () => t('gallery.sort_level') },
];
const getInitialSort = () => {
  const v = new URLSearchParams(window.location.search).get('sort') || '';
  return SORT_OPTIONS.some(o => o.value === v) ? v : '';
};

// AvatarCard.jsx의 convertToArgbColor 단순 버전 — slot 배경색용.
function getSlotBgColor(colorValue) {
  if (!colorValue) return '#2a2a2a';
  let colorInt;
  if (typeof colorValue === 'string' && colorValue.toLowerCase().startsWith('0x')) {
    colorInt = parseInt(colorValue, 16);
  } else {
    colorInt = parseInt(colorValue, 10);
  }
  const a = ((colorInt >> 24) & 0xFF) / 255;
  const r = (colorInt >> 16) & 0xFF;
  const g = (colorInt >> 8) & 0xFF;
  const b = colorInt & 0xFF;
  if (a < 0.01) return '#2a2a2a';
  return `rgb(${r}, ${g}, ${b})`;
}

function AvatarGrid({ onOpenModal }) {
  // Get initial page from URL
  const getInitialPage = () => {
    const params = new URLSearchParams(window.location.search);
    const page = parseInt(params.get('page'), 10);
    return (page && page > 0) ? page - 1 : 0;
  };

  const [avatars, setAvatars] = useState([]);
  const [currentPage, setCurrentPage] = useState(getInitialPage);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [sort, setSort] = useState(getInitialSort);
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef(null);

  // 정렬 메뉴: 바깥 클릭·Esc 로 닫기
  useEffect(() => {
    if (!sortOpen) return;
    const onDown = (e) => { if (!sortRef.current?.contains(e.target)) setSortOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setSortOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [sortOpen]);

  const gridElRef = useRef(null);
  const cardRefsRef = useRef(new Map());

  const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE);
  const currentPageNum = currentPage + 1;

  // oz-avatar-grid 모듈 스크립트 로드 (한 번만)
  useEffect(() => {
    ensureOzGridScript();
  }, []);

  // 페이지 데이터 fetch
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    cardRefsRef.current.clear();
    // 그리드 컴포넌트가 준비될 때까지 스켈레톤을 유지 — 카드 CSS 배경이 먼저 보였다가 캔버스 배경으로 바뀌는 깜빡임 방지 (최대 5초)
    const gridReady = Promise.race([
      customElements.whenDefined('oz-avatar-grid'),
      new Promise((r) => setTimeout(r, 5000)),
    ]);
    Promise.all([fetchAvatars(currentPage, ITEMS_PER_PAGE, sort), gridReady]).then(([{ avatars, total }]) => {
      if (cancelled) return;
      setAvatars(avatars);
      setTotalCount(total);
      setLoading(false);
    }).catch(err => {
      if (cancelled) return;
      console.error('[AvatarGrid] fetch 실패:', err);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [currentPage, sort]);

  // 카드 mount 후 oz-avatar-grid에 slots 전달.
  // 렌더 다음 프레임에 ref가 모두 채워지고 customElements.define도 끝난 상태에서 호출.
  useEffect(() => {
    if (avatars.length === 0) return;
    let cancelled = false;
    customElements.whenDefined('oz-avatar-grid').then(() => {
      if (cancelled) return;
      requestAnimationFrame(() => {
        if (cancelled) return;
        const grid = gridElRef.current;
        if (!grid || !grid.setSlots) return;
        const slots = avatars
          .map(a => ({
            id: String(a.id),
            presetUrl: `${API_BASE_URL}/accounts/${a.id}/avatar-json/`,
            element: cardRefsRef.current.get(String(a.id)),
            bgColor: getSlotBgColor(a.backgroundColor),
            snapshotUrl: a.fullImageUrl || undefined,
          }))
          .filter(s => s.element);
        grid.setSlots(slots);
      });
    });
    return () => { cancelled = true; };
  }, [avatars]);

  // oz-avatar-grid 이벤트 → 스피너 제거
  useEffect(() => {
    const grid = gridElRef.current;
    if (!grid) return;

    const removeSpinner = (slot) => {
      slot?.querySelector('.card-avatar-loading')?.remove();
    };

    const onLoaded = (e) => {
      const id = e.detail?.id;
      const slot = cardRefsRef.current.get(id);
      removeSpinner(slot);
      // 캔버스가 그 카드의 배경/외곽선을 그렸으니 React 카드는 visual 제거
      slot?.closest('.avatar-card')?.classList.add('canvas-ready');
    };
    const onError = (e) => {
      const id = e.detail?.id;
      const slot = cardRefsRef.current.get(id);
      removeSpinner(slot);
    };
    const onContextLost = () => {
      for (const id of cardRefsRef.current.keys()) {
        const slot = cardRefsRef.current.get(id);
        removeSpinner(slot);
      }
    };

    grid.addEventListener('slot-loaded', onLoaded);
    grid.addEventListener('slot-error', onError);
    grid.addEventListener('gl-context-lost', onContextLost);
    return () => {
      grid.removeEventListener('slot-loaded', onLoaded);
      grid.removeEventListener('slot-error', onError);
      grid.removeEventListener('gl-context-lost', onContextLost);
    };
  }, [avatars]);

  // 페이지 전환
  const goToPage = (pageNum) => {
    track('Page Navigation', { page_number: pageNum });
    setCurrentPage(pageNum - 1);
    const url = new URL(window.location);
    if (pageNum === 1) url.searchParams.delete('page');
    else url.searchParams.set('page', pageNum);
    window.history.pushState({}, '', url);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // 정렬 변경 → 1페이지로
  const changeSort = (value) => {
    track('Gallery Sort', { sort: value || 'default' });
    setSort(value);
    setCurrentPage(0);
    const url = new URL(window.location);
    if (value) url.searchParams.set('sort', value);
    else url.searchParams.delete('sort');
    url.searchParams.delete('page');
    window.history.pushState({}, '', url);
  };

  const handleCtaClick = () => {
    trackButtonClick('create_my_own_avatar_cta');
    onOpenModal();
  };

  // 페이지네이션 버튼
  const getPaginationButtons = () => {
    const buttons = [];
    const maxVisiblePages = 4;
    if (totalPages <= maxVisiblePages + 2) {
      for (let i = 1; i <= totalPages; i++) buttons.push(i);
    } else if (currentPageNum <= 3) {
      for (let i = 1; i <= maxVisiblePages; i++) buttons.push(i);
      buttons.push('...');
      buttons.push(totalPages);
    } else if (currentPageNum >= totalPages - 2) {
      buttons.push(1);
      buttons.push('...');
      for (let i = totalPages - maxVisiblePages + 1; i <= totalPages; i++) buttons.push(i);
    } else {
      buttons.push(1);
      buttons.push('...');
      for (let i = currentPageNum - 1; i <= currentPageNum + 1; i++) buttons.push(i);
      buttons.push('...');
      buttons.push(totalPages);
    }
    return buttons;
  };

  return (
    <>
      <section className="avatar-grid-section">
        <div className="section-header">
          <h2 className="section-title">{t('gallery.title')}</h2>
          <div className={`sort-dropdown ${sortOpen ? 'open' : ''}`} ref={sortRef}>
            <button
              type="button"
              className="sort-trigger"
              aria-haspopup="listbox"
              aria-expanded={sortOpen}
              aria-label={t('gallery.sort')}
              onClick={() => setSortOpen(o => !o)}
            >
              {(SORT_OPTIONS.find(o => o.value === sort) || SORT_OPTIONS[0]).label()}
              <svg className="sort-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {sortOpen && (
              <ul className="sort-menu" role="listbox">
                {SORT_OPTIONS.map(o => (
                  <li
                    key={o.value || 'default'}
                    role="option"
                    aria-selected={sort === o.value}
                    className={`sort-option ${sort === o.value ? 'active' : ''}`}
                    onClick={() => {
                      setSortOpen(false);
                      if (sort !== o.value) changeSort(o.value);
                    }}
                  >
                    {o.label()}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="avatar-grid-container">
          <div className="avatar-grid">
            {avatars.map((avatar, index) => (
              <AvatarCard
                key={avatar.id}
                avatar={avatar}
                index={index}
                registerSlot={(el) => {
                  if (el) cardRefsRef.current.set(String(avatar.id), el);
                  else cardRefsRef.current.delete(String(avatar.id));
                }}
                onHover={(hover) => {
                  gridElRef.current?.setHover?.(String(avatar.id), hover);
                }}
              />
            ))}
            {loading && Array.from({ length: ITEMS_PER_PAGE }).map((_, i) => (
              <SkeletonCard key={`skeleton-${currentPage}-${i}`} />
            ))}
          </div>

          <oz-avatar-grid
            ref={gridElRef}
            base-url={AVATAR_CDN_BASE}
          />
        </div>

        {/* Pagination */}
        {totalPages >= 1 && (
          <div className="pagination">
            <button
              className="pagination-arrow"
              onClick={() => goToPage(currentPageNum - 1)}
              disabled={currentPageNum === 1}
            >
              ‹
            </button>

            {getPaginationButtons().map((btn, index) => (
              btn === '...' ? (
                <span key={`ellipsis-${index}`} className="pagination-ellipsis">...</span>
              ) : (
                <button
                  key={btn}
                  className={`pagination-btn ${currentPageNum === btn ? 'active' : ''}`}
                  onClick={() => goToPage(btn)}
                >
                  {btn}
                </button>
              )
            ))}

            <button
              className="pagination-arrow"
              onClick={() => goToPage(currentPageNum + 1)}
              disabled={currentPageNum === totalPages}
            >
              ›
            </button>
          </div>
        )}

        {/* Create Avatar CTA */}
        {!loading && avatars.length > 0 && (
          <div className="create-avatar-cta">
            <p className="cta-text">{t('gallery.cta_text')}</p>
            <button className="cta-button" onClick={handleCtaClick}>
              {t('gallery.cta_button')}
            </button>
          </div>
        )}
      </section>
    </>
  );
}

export default AvatarGrid;
