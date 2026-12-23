import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useSession } from '@/data/session';
import { fonts } from '@/theme/tokens';

/**
 * Editorial SVG illustration showing MoMo, Bank, and Cash streams
 * converging into one clear ledger view with bills reserved.
 */
export function WelcomeHeroIllustration({ compact = false }: { compact?: boolean }) {
  const { colors, themeMode } = useSession();

  const backCardFill = colors.soft;
  const cardFill = colors.surface;
  const cardStroke = themeMode === 'dark' ? '#2A5544' : colors.border;
  const trackFill = themeMode === 'dark' ? '#1A3A2E' : colors.soft;
  const lineStroke = themeMode === 'dark' ? '#2F5E4B' : colors.border;
  const goldStroke = colors.gold;
  const pillFill = colors.surface;
  const pillStroke = themeMode === 'dark' ? '#2A5544' : colors.border;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.wrap, compact && styles.wrapCompact]}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 320 224"
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Subtle architectural background frame */}
        <Circle
          cx="160"
          cy="94"
          r="84"
          fill="none"
          stroke={colors.goldBorder}
          strokeWidth="1"
          strokeDasharray="3 5"
          opacity={themeMode === 'dark' ? 0.55 : 0.75}
        />

        {/* Offset depth sheet behind main ledger card */}
        <Rect
          x="48"
          y="24"
          width="224"
          height="112"
          rx="16"
          fill={backCardFill}
          stroke={cardStroke}
          strokeWidth="1"
        />

        {/* Main elevated ledger card */}
        <Rect
          x="40"
          y="16"
          width="240"
          height="114"
          rx="16"
          fill={cardFill}
          stroke={cardStroke}
          strokeWidth="1.25"
        />

        {/* Subtle gold corner accent rule */}
        <Path
          d="M 56 32 L 72 32"
          stroke={goldStroke}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <SvgText
          x="56"
          y="48"
          fill={colors.inkMuted}
          fontSize="10.5"
          fontFamily={fonts.medium}
        >
          Safe to spend
        </SvgText>

        {/* Currency badge */}
        <Rect
          x="224"
          y="33"
          width="40"
          height="20"
          rx="10"
          fill={colors.goldSoft}
          stroke={colors.goldBorder}
          strokeWidth="1"
        />
        <SvgText
          x="244"
          y="46.5"
          fill={colors.goldText}
          fontSize="10"
          fontFamily={fonts.bold}
          textAnchor="middle"
        >
          GH₵
        </SvgText>

        {/* Abstract editorial balance lines (non-misleading, calm) */}
        <Rect x="56" y="60" width="98" height="12" rx="6" fill={colors.ink} opacity={0.86} />
        <Rect x="160" y="63" width="34" height="7" rx="3.5" fill={colors.inkSubtle} opacity={0.45} />

        {/* Allocation track: Safe to spend (emerald) + Bills reserved (gold) */}
        <Rect x="56" y="86" width="208" height="8" rx="4" fill={trackFill} />
        <Rect x="56" y="86" width="134" height="8" rx="4" fill={colors.income} />
        <Rect x="193" y="86" width="71" height="8" rx="4" fill={goldStroke} />

        {/* Legend dots */}
        <Circle cx="60" cy="110" r="3" fill={colors.income} />
        <SvgText x="68" y="113" fill={colors.inkMuted} fontSize="9.5" fontFamily={fonts.medium}>
          Available
        </SvgText>
        <Circle cx="188" cy="110" r="3" fill={goldStroke} />
        <SvgText x="196" y="113" fill={colors.inkMuted} fontSize="9.5" fontFamily={fonts.medium}>
          Bills set aside
        </SvgText>

        {/* Converging fine hairlines from MoMo, Bank, and Cash */}
        <Path
          d="M 62 172 C 62 148, 118 152, 134 130"
          fill="none"
          stroke={lineStroke}
          strokeWidth="1.25"
        />
        <Line
          x1="160"
          y1="172"
          x2="160"
          y2="130"
          stroke={goldStroke}
          strokeWidth="1.25"
        />
        <Path
          d="M 258 172 C 258 148, 202 152, 186 130"
          fill="none"
          stroke={lineStroke}
          strokeWidth="1.25"
        />

        {/* Gold junction nodes */}
        <Circle cx="134" cy="130" r="2.75" fill={cardFill} stroke={goldStroke} strokeWidth="1.25" />
        <Circle cx="160" cy="130" r="2.75" fill={cardFill} stroke={goldStroke} strokeWidth="1.25" />
        <Circle cx="186" cy="130" r="2.75" fill={cardFill} stroke={goldStroke} strokeWidth="1.25" />

        {/* Three source nodes: MoMo, Bank, Cash */}
        {/* MoMo */}
        <Rect x="22" y="172" width="80" height="36" rx="12" fill={pillFill} stroke={pillStroke} strokeWidth="1.15" />
        <Rect x="34" y="182.5" width="10" height="15" rx="2.5" fill="none" stroke={colors.income} strokeWidth="1.3" />
        <Line x1="38" y1="194" x2="40" y2="194" stroke={goldStroke} strokeWidth="1.3" strokeLinecap="round" />
        <SvgText x="52" y="193.5" fill={colors.ink} fontSize="11" fontFamily={fonts.semiBold}>
          MoMo
        </SvgText>

        {/* Bank */}
        <Rect x="120" y="172" width="80" height="36" rx="12" fill={pillFill} stroke={pillStroke} strokeWidth="1.15" />
        <Path
          d="M 132 187 L 139 182 L 146 187 Z"
          fill="none"
          stroke={goldStroke}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <Line x1="134.5" y1="187" x2="134.5" y2="195" stroke={colors.ink} strokeWidth="1.2" />
        <Line x1="139" y1="187" x2="139" y2="195" stroke={colors.ink} strokeWidth="1.2" />
        <Line x1="143.5" y1="187" x2="143.5" y2="195" stroke={colors.ink} strokeWidth="1.2" />
        <Line x1="132" y1="196" x2="146" y2="196" stroke={colors.ink} strokeWidth="1.3" strokeLinecap="round" />
        <SvgText x="155" y="193.5" fill={colors.ink} fontSize="11" fontFamily={fonts.semiBold}>
          Bank
        </SvgText>

        {/* Cash */}
        <Rect x="218" y="172" width="80" height="36" rx="12" fill={pillFill} stroke={pillStroke} strokeWidth="1.15" />
        <Rect x="230" y="184" width="16" height="11" rx="2" fill="none" stroke={colors.income} strokeWidth="1.3" />
        <Circle cx="238" cy="189.5" r="2.2" fill="none" stroke={goldStroke} strokeWidth="1.25" />
        <SvgText x="254" y="193.5" fill={colors.ink} fontSize="11" fontFamily={fonts.semiBold}>
          Cash
        </SvgText>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    maxWidth: 340,
    aspectRatio: 320 / 224,
    alignSelf: 'center',
  },
  wrapCompact: {
    maxWidth: 270,
  },
});
