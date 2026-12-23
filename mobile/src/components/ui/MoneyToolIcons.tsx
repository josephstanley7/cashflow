import React from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

export function InsightsArt({ size = 66 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72" fill="none">
      <Defs>
        <LinearGradient id="insCard" x1="8" y1="10" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.24" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0.06" />
        </LinearGradient>
        <LinearGradient id="insBar1" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#A7F3D0" />
          <Stop offset="1" stopColor="#34D399" />
        </LinearGradient>
        <LinearGradient id="insBar2" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FDE68A" />
          <Stop offset="1" stopColor="#D99B38" />
        </LinearGradient>
      </Defs>
      <Rect x="6" y="10" width="60" height="54" rx="16" fill="url(#insCard)" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.2" />
      <Rect x="16" y="39" width="9" height="17" rx="4.5" fill="url(#insBar1)" fillOpacity="0.75" />
      <Rect x="29" y="30" width="9" height="26" rx="4.5" fill="url(#insBar1)" />
      <Rect x="42" y="21" width="11" height="35" rx="5.5" fill="url(#insBar2)" />
      <Path
        d="M16 32C22 30 26 24 33 24C39 24 43 17 52 15"
        stroke="#FEF3C7"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <Circle cx="53" cy="15" r="4.5" fill="#FDE68A" stroke="#0F2F23" strokeWidth="1.5" />
    </Svg>
  );
}

export function BudgetsArt({ size = 66 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72" fill="none">
      <Defs>
        <LinearGradient id="budBg" x1="10" y1="8" x2="62" y2="64" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.26" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0.08" />
        </LinearGradient>
        <LinearGradient id="budArc" x1="16" y1="14" x2="58" y2="56" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FEF08A" />
          <Stop offset="1" stopColor="#F59E0B" />
        </LinearGradient>
      </Defs>
      <Circle cx="36" cy="36" r="28" fill="url(#budBg)" stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="1.2" />
      <Circle cx="36" cy="36" r="18" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="7" />
      <Path
        d="M36 18 A18 18 0 1 1 20.5 45"
        stroke="url(#budArc)"
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      <Circle cx="36" cy="36" r="9.5" fill="#FFFFFF" fillOpacity="0.92" />
      <Path d="M32.5 36.2L35 38.7L40 33.4" stroke="#7A4F12" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function GoalsArt({ size = 66 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72" fill="none">
      <Defs>
        <LinearGradient id="goalCoin" x1="28" y1="6" x2="46" y2="26" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FEF08A" />
          <Stop offset="1" stopColor="#D99B38" />
        </LinearGradient>
        <LinearGradient id="goalPot" x1="14" y1="24" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" />
          <Stop offset="1" stopColor="#D1FAE5" stopOpacity="0.88" />
        </LinearGradient>
      </Defs>
      <Circle cx="36" cy="17" r="9.5" fill="url(#goalCoin)" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.4" />
      <Path d="M36 12.5V21.5M39 14.5C38 13.7 36.5 13.7 35 14.2C33.5 14.7 33.5 16.5 35.5 17C38 17.6 38.5 19.3 36.5 19.9C35 20.3 33.8 19.8 33 19.2" stroke="#7A4F12" strokeWidth="1.6" strokeLinecap="round" />
      <Rect x="22" y="25" width="28" height="7" rx="3.5" fill="#A7F3D0" />
      <Path
        d="M17 37C17 31.5 22 29 36 29C50 29 55 31.5 55 37V49C55 56.5 47.5 61 36 61C24.5 61 17 56.5 17 49V37Z"
        fill="url(#goalPot)"
      />
      <Rect x="29" y="34" width="14" height="3.2" rx="1.6" fill="#0F2F23" fillOpacity="0.28" />
      <Circle cx="47" cy="49" r="7" fill="#10B981" stroke="#FFFFFF" strokeWidth="1.8" />
      <Path d="M44.3 49.1L46.2 51L49.8 47.3" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function CategoriesArt({ size = 66 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72" fill="none">
      <Defs>
        <LinearGradient id="catBack" x1="10" y1="10" x2="46" y2="56" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.45" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0.18" />
        </LinearGradient>
        <LinearGradient id="catFront" x1="22" y1="16" x2="62" y2="62" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.96" />
          <Stop offset="1" stopColor="#E0F2FE" stopOpacity="0.88" />
        </LinearGradient>
      </Defs>
      <Rect x="10" y="16" width="32" height="40" rx="10" transform="rotate(-10 10 16)" fill="url(#catBack)" stroke="#FFFFFF" strokeOpacity="0.3" strokeWidth="1.2" />
      <Rect x="25" y="15" width="36" height="44" rx="11" fill="url(#catFront)" />
      <Rect x="32" y="23" width="14" height="4.5" rx="2.25" fill="#D99B38" />
      <Rect x="32" y="32" width="22" height="3.5" rx="1.75" fill="#1E3A5F" fillOpacity="0.42" />
      <Rect x="32" y="39" width="18" height="3.5" rx="1.75" fill="#1E3A5F" fillOpacity="0.3" />
      <Rect x="32" y="46" width="13" height="3.5" rx="1.75" fill="#1E3A5F" fillOpacity="0.22" />
      <Circle cx="56" cy="52" r="8" fill="#10B981" stroke="#FFFFFF" strokeWidth="2" />
      <Path d="M52.8 52.1L55 54.3L59.4 49.8" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
