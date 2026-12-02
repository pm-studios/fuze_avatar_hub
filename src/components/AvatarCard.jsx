import { forwardRef } from 'react';
import { track } from '../utils/mixpanel';
import './AvatarCard.css';
import { t } from '../i18n';

// Fallback data for avatars without message or cover image
const defaultStatusMessages = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => t(`card.status_${n}`));

// 앱에서 고르는 정해진 상태 문구(영어 원문) → 시트 키. 목록에 없는 문구는 그대로 보여 준다.
const PRESET_MESSAGES = {
  'How about this?': 'card.msg.how_about_this',
  'Now playing...': 'card.msg.now_playing',
  'I played this': 'card.msg.i_played_this',
  'My top pick!': 'card.msg.my_top_pick',
  'My top game is': 'card.msg.my_top_game_is',
  'All-time favorite': 'card.msg.all_time_favorite',
  'My fave game is': 'card.msg.my_fave_game_is',
};
const translateMessage = (m) => (PRESET_MESSAGES[m?.trim()] ? t(PRESET_MESSAGES[m.trim()]) : m);

const defaultGameCovers = [
  "https://images.igdb.com/igdb/image/upload/t_cover_big/co9rk1.webp",
  "https://images.igdb.com/igdb/image/upload/t_cover_big/coaend.webp",
  "https://images.igdb.com/igdb/image/upload/t_cover_big/coabe0.webp",
  "https://images.igdb.com/igdb/image/upload/t_cover_big/coa5zt.webp",
  "https://images.igdb.com/igdb/image/upload/t_cover_big/co9yvu.webp"
];

/**
 * Convert background_custom_color (hex or decimal string) to CSS ARGB color
 * @param {string} colorValue - Color value like "0xFF6B5A36" or decimal string
 * @returns {string} CSS color in rgba format
 */
const convertToArgbColor = (colorValue) => {
  if (!colorValue) return null;

  let colorInt;

  // Handle hex string (e.g., "0xFF6B5A36" or "0XFFFFFFFF")
  if (typeof colorValue === 'string' && colorValue.toLowerCase().startsWith('0x')) {
    colorInt = parseInt(colorValue, 16);
  }
  // Handle decimal string or number
  else {
    colorInt = parseInt(colorValue, 10);
  }

  // Extract ARGB components
  const a = ((colorInt >> 24) & 0xFF) / 255; // Alpha
  const r = (colorInt >> 16) & 0xFF;         // Red
  const g = (colorInt >> 8) & 0xFF;          // Green
  const b = colorInt & 0xFF;                 // Blue

  // If alpha is 0 or very low (transparent), return null to use default color
  if (a < 0.01) return null;

  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

const AvatarCard = forwardRef(({ avatar, index = 0, registerSlot, onHover }, ref) => {
  const handleClick = () => {
    track('Avatar Card Click', {
      avatar_id: avatar.id,
      avatar_name: avatar.name,
      avatar_level: avatar.level,
    });
    window.open(avatar.profileUrl, '_blank', 'noopener,noreferrer');
  };

  // Use custom background color if available, otherwise use dark grey
  const customColor = avatar.backgroundColor ? convertToArgbColor(avatar.backgroundColor) : null;
  const baseColor = customColor || '#2a2a2a';

  // 캔버스 로딩 fallback — baseColor를 grey와 blend해서 흐리게 (30% color + 70% grey).
  // 캔버스 ready되면 .canvas-ready 클래스가 추가되어 background 자체가 hide.
  const baseColorFallback = (() => {
    let r, g, b;
    const m = baseColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (m) {
      r = parseInt(m[1]); g = parseInt(m[2]); b = parseInt(m[3]);
    } else if (baseColor.startsWith('#')) {
      const hex = baseColor.replace('#', '');
      r = parseInt(hex.substr(0, 2), 16);
      g = parseInt(hex.substr(2, 2), 16);
      b = parseInt(hex.substr(4, 2), 16);
    } else {
      return baseColor;
    }
    // 90% baseColor + 10% dark grey (#2a2a2a = 42)
    const mix = 0.9;
    const dr = Math.round(r * mix + 42 * (1 - mix));
    const dg = Math.round(g * mix + 42 * (1 - mix));
    const db = Math.round(b * mix + 42 * (1 - mix));
    return `rgb(${dr}, ${dg}, ${db})`;
  })();

  // Create layered gradient background with depth
  // Multiple overlapping gradients create a sense of space and atmosphere
  const createDepthGradient = (color) => {
    return `
      radial-gradient(ellipse at 30% 30%, rgba(255, 255, 255, 0.15) 0%, transparent 40%),
      radial-gradient(ellipse at 85% 75%, rgba(255, 255, 255, 0.12) 0%, transparent 45%),
      radial-gradient(ellipse at 70% 80%, rgba(0, 0, 0, 0.25) 0%, transparent 50%),
      ${color}
    `.trim();
  };

  const bgGradient = createDepthGradient(baseColorFallback);

  // Convert baseColor to rgba with transparency and brightness adjustment for footer
  const getColorWithAlpha = (color, alpha, brightnessIncrease = 0) => {
    let r, g, b;

    // If color is already rgba, extract rgb parts
    if (color.startsWith('rgba')) {
      const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (match) {
        r = parseInt(match[1]);
        g = parseInt(match[2]);
        b = parseInt(match[3]);
      }
    }
    // If color is hex, convert to rgba
    else if (color.startsWith('#')) {
      const hex = color.replace('#', '');
      r = parseInt(hex.substr(0, 2), 16);
      g = parseInt(hex.substr(2, 2), 16);
      b = parseInt(hex.substr(4, 2), 16);
    }
    else {
      // Fallback to black
      r = g = b = 0;
    }

    // Increase brightness by percentage (e.g., 0.2 = 20% brighter)
    if (brightnessIncrease > 0) {
      r = Math.min(255, Math.round(r + (255 - r) * brightnessIncrease));
      g = Math.min(255, Math.round(g + (255 - g) * brightnessIncrease));
      b = Math.min(255, Math.round(b + (255 - b) * brightnessIncrease));
    }

    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };

  const footerBgColor = getColorWithAlpha(baseColor, 0.4, 0.2);

  // Calculate text color based on background brightness
  const getTextColor = (color) => {
    let r, g, b;

    // If color is already rgba, extract rgb parts
    if (color.startsWith('rgba')) {
      const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (match) {
        r = parseInt(match[1]);
        g = parseInt(match[2]);
        b = parseInt(match[3]);
      }
    }
    // If color is hex, convert to rgba
    else if (color.startsWith('#')) {
      const hex = color.replace('#', '');
      r = parseInt(hex.substr(0, 2), 16);
      g = parseInt(hex.substr(2, 2), 16);
      b = parseInt(hex.substr(4, 2), 16);
    }
    else {
      // Fallback to white text for unknown color format
      return 'white';
    }

    // Calculate brightness using the provided formula
    const brightness = (r * 299 + g * 587 + b * 114) / 1000;
    return brightness < 186 ? "white" : "black";
  };

  const textColor = getTextColor(baseColor);

  // Use real data if available, otherwise use fallback
  const statusMessage = translateMessage(avatar.message) || defaultStatusMessages[index % defaultStatusMessages.length];
  const gameCover = avatar.coverImageUrl || defaultGameCovers[index % defaultGameCovers.length];

  return (
    <div
      ref={ref}
      className="avatar-card"
      onClick={handleClick}
      style={{
        background: bgGradient
      }}
    >
      <div className="card-header">
        <div className="card-header-text">
          <span className="card-name" style={{ color: textColor }}>{avatar.name}</span>
          <span className="card-level" style={{ color: textColor }}>{t('card.level', { n: avatar.level })}</span>
        </div>
      </div>

      <div
        className="card-avatar-slot"
        ref={(el) => {
          if (registerSlot) registerSlot(el);
          if (typeof ref === "function") ref(el);
          else if (ref) ref.current = el;
        }}
        data-avatar-id={avatar.id}
        onMouseEnter={() => onHover?.(true)}
        onMouseLeave={() => onHover?.(false)}
      >
        {/* 로딩 스피너 — 전신샷이 있으면 oz-avatar-grid 가 그 사진을 띄우므로 없음. slot-loaded 이벤트 시 React가 동적 제거 */}
        {!avatar.fullImageUrl && (
          <div className="card-avatar-loading">
            <div className="card-avatar-spinner" />
          </div>
        )}
      </div>

      <div className="card-footer" style={{ background: footerBgColor }}>
        <div className="card-status-wrapper">
          <span className="card-status card-status-default" style={{ color: textColor }}>{statusMessage}</span>
          {avatar.gameName && (
            <span className="card-status card-status-game" style={{ color: textColor }}>{avatar.gameName}</span>
          )}
        </div>
        <div className="card-game-icon">
          <img src={gameCover} alt={t('card.game_cover_alt')} className="game-thumbnail" loading="lazy" />
        </div>
      </div>
    </div>
  );
});

AvatarCard.displayName = 'AvatarCard';

export default AvatarCard;
