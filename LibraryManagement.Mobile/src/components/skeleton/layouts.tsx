import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SkeletonBox, SkeletonGroup, SkeletonText } from './skeleton';

// Placeholders that copy the real components' sizes, spacing and radii, so nothing moves when the data arrives.

const SIDE = 20;
const GAP = 16;

/** Matches BookCard: 2:3 cover with a heart, a two-line title, author and availability. */
export function SkeletonBookCard({ width }: { width: number }) {
  const coverRadius = Math.max(6, width * 0.06);
  return (
    <View style={{ width }}>
      <View>
        <SkeletonBox width={width} height={Math.round(width * 1.5)} radius={coverRadius} />
        <SkeletonBox width={32} height={32} radius={16} style={styles.heart} />
      </View>
      <View style={styles.cardInfo}>
        <View style={styles.cardTitle}>
          <SkeletonText lines={2} lineHeight={14} gap={8} lastWidth="55%" />
        </View>
        <SkeletonBox width="55%" height={12} radius={6} style={styles.cardAuthor} />
        <SkeletonBox width={84} height={24} radius={Radius.pill} style={styles.cardBadge} />
      </View>
    </View>
  );
}

/** The two-column grid used by Explore and Favorites. */
export function SkeletonBookGrid({ count = 6, cardWidth, label = 'Loading books' }: { count?: number; cardWidth: number; label?: string }) {
  const rows = Array.from({ length: Math.ceil(count / 2) }, (_, row) => row);
  return (
    <SkeletonGroup label={label} style={styles.grid}>
      {rows.map((row) => (
        <View key={row} style={styles.gridRow}>
          <SkeletonBookCard width={cardWidth} />
          {row * 2 + 1 < count ? <SkeletonBookCard width={cardWidth} /> : null}
        </View>
      ))}
    </SkeletonGroup>
  );
}

/** A horizontal row of book cards (Home shelves). */
export function SkeletonShelf({ label = 'Loading books' }: { label?: string }) {
  return (
    <SkeletonGroup label={label} style={styles.shelf}>
      {[0, 1, 2, 3].map((key) => (
        <SkeletonBookCard key={key} width={128} />
      ))}
    </SkeletonGroup>
  );
}

/** Matches FeaturedBookCard: text and two buttons on the left, the cover on the right. */
export function SkeletonFeaturedBook() {
  const theme = useTheme();
  return (
    <SkeletonGroup label="Loading featured book">
      <View style={[styles.featured, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
        <View style={styles.featuredTexts}>
          <SkeletonBox width={90} height={11} radius={6} />
          <SkeletonText lines={2} lineHeight={22} gap={8} lastWidth="70%" />
          <SkeletonBox width="45%" height={12} radius={6} />
          <SkeletonText lines={3} lineHeight={11} gap={7} lastWidth="55%" />
          <View style={styles.featuredButtons}>
            <SkeletonBox width={108} height={40} radius={Radius.pill} />
            <SkeletonBox width={84} height={40} radius={Radius.pill} />
          </View>
        </View>
        <SkeletonBox width={112} height={168} radius={7} style={styles.featuredCover} />
      </View>
    </SkeletonGroup>
  );
}

/** Matches the category chip row on Home. */
export function SkeletonCategoryChips() {
  return (
    <SkeletonGroup label="Loading categories" style={styles.chips}>
      {[96, 84, 112, 92, 104].map((width, index) => (
        <SkeletonBox key={index} width={width} height={38} radius={Radius.pill} />
      ))}
    </SkeletonGroup>
  );
}

/** The Home greeting and avatar, for the moment before the signed-in user is known. */
export function SkeletonHomeHeader() {
  return (
    <SkeletonGroup label="Loading" style={styles.homeHeader}>
      <View style={styles.homeHeaderTexts}>
        <SkeletonBox width="48%" height={26} radius={13} />
        <SkeletonBox width="34%" height={26} radius={13} />
      </View>
      <SkeletonBox width={46} height={46} radius={23} />
    </SkeletonGroup>
  );
}

/** Matches LoanCard. History loans have no progress bar or Return button. */
export function SkeletonLoanCard({ active = true }: { active?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.loan, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.loanRow}>
        <SkeletonBox width={72} height={108} radius={Radius.sm} />
        <View style={styles.loanInfo}>
          <SkeletonBox width="80%" height={16} radius={8} />
          <SkeletonBox width="50%" height={12} radius={6} />
          <SkeletonBox width="45%" height={12} radius={6} />
          <SkeletonBox width="62%" height={12} radius={6} />
          <SkeletonBox width={92} height={24} radius={Radius.pill} style={styles.loanBadge} />
        </View>
      </View>
      {active ? <SkeletonBox height={6} radius={3} /> : null}
      {active ? <SkeletonBox height={40} radius={Radius.pill} /> : null}
    </View>
  );
}

export function SkeletonLoanList({ count = 3, active = true }: { count?: number; active?: boolean }) {
  return (
    <SkeletonGroup label="Loading your books" style={styles.loanList}>
      {Array.from({ length: count }, (_, index) => (
        <SkeletonLoanCard key={index} active={active} />
      ))}
    </SkeletonGroup>
  );
}

/** Matches the Book details screen: cover and title block, the tabs and text, the facts card and the bottom bar. */
export function SkeletonBookDetails() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <SkeletonGroup label="Loading book" style={[styles.detailsRoot, { backgroundColor: theme.background, paddingTop: insets.top + 64 }]}>
      <View style={styles.dTop}>
        <SkeletonBox width={150} height={225} radius={9} />
        <View style={styles.dTopText}>
          <SkeletonText lines={2} lineHeight={22} gap={8} lastWidth="70%" />
          <SkeletonBox width="55%" height={14} radius={7} />
          <SkeletonBox width={96} height={30} radius={Radius.pill} />
          <SkeletonBox width={120} height={30} radius={Radius.pill} />
        </View>
      </View>

      <View style={styles.dPadded}>
        <View style={styles.dTabs}>
          {[44, 60, 48, 52].map((width, index) => (
            <SkeletonBox key={index} width={width} height={14} radius={7} />
          ))}
        </View>
        <SkeletonText lines={4} lineHeight={13} gap={11} lastWidth="60%" />
        <SkeletonBox width={90} height={14} radius={7} />
      </View>

      <View style={styles.dPadded}>
        <View style={[styles.dFacts, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
          {[0, 1, 2, 3].map((key) => (
            <View key={key} style={styles.fact}>
              <SkeletonBox width="45%" height={10} radius={5} />
              <SkeletonBox width="70%" height={15} radius={8} />
            </View>
          ))}
        </View>
      </View>

      <View
        style={[
          styles.actionBar,
          Shadow.floating,
          { backgroundColor: theme.background, paddingBottom: Math.max(insets.bottom, 12) + 4, flexDirection: 'row', gap: 10 },
        ]}>
        <SkeletonBox height={52} radius={Radius.pill} style={styles.dMainButton} />
        <SkeletonBox height={52} radius={Radius.pill} style={styles.dSideButton} />
      </View>
    </SkeletonGroup>
  );
}

/** Matches the Profile card and menu, for the moment before the signed-in user is known. */
export function SkeletonProfile() {
  const theme = useTheme();
  return (
    <SkeletonGroup label="Loading profile" style={styles.profile}>
      <View style={[styles.profileHero, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
        <SkeletonBox width={88} height={88} radius={44} style={styles.avatar} />
        <SkeletonBox width="50%" height={26} radius={13} />
        <SkeletonBox width="62%" height={14} radius={7} />
        <SkeletonBox width={72} height={24} radius={Radius.pill} style={styles.profileBadge} />
      </View>
      <View style={[styles.menu, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
        {[0, 1].map((key) => (
          <View key={key} style={styles.menuRow}>
            <SkeletonBox width={38} height={38} radius={19} />
            <SkeletonBox width="46%" height={15} radius={8} style={styles.menuLabel} />
            <SkeletonBox width={52} height={12} radius={6} />
          </View>
        ))}
      </View>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  // book card
  heart: { position: 'absolute', top: 8, right: 8 },
  cardInfo: { paddingTop: 10, gap: 2 },
  cardTitle: { height: 40, justifyContent: 'flex-start' },
  cardAuthor: { marginTop: 2 },
  cardBadge: { marginTop: 8 },
  // grid / shelf
  grid: { paddingHorizontal: SIDE, paddingBottom: 32, gap: 22 },
  gridRow: { flexDirection: 'row', gap: GAP },
  shelf: { flexDirection: 'row', gap: 14, paddingHorizontal: SIDE },
  // featured
  featured: { minHeight: 208, flexDirection: 'row', borderRadius: Radius.xl, padding: 20, gap: 14 },
  featuredTexts: { flex: 1, gap: 8 },
  featuredButtons: { flexDirection: 'row', gap: 8, marginTop: 6 },
  featuredCover: { alignSelf: 'center' },
  // chips / header
  chips: { flexDirection: 'row', gap: 10, paddingHorizontal: SIDE },
  homeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SIDE },
  homeHeaderTexts: { flex: 1, gap: 14 },
  // loans
  loanList: { paddingHorizontal: SIDE, gap: 14 },
  loan: { padding: 14, gap: 12, borderRadius: Radius.lg },
  loanRow: { flexDirection: 'row', gap: 14 },
  loanInfo: { flex: 1, gap: 8, paddingTop: 2 },
  loanBadge: { marginTop: 4 },
  // details
  detailsRoot: { flex: 1, gap: 22 },
  dTop: { flexDirection: 'row', gap: 18, paddingHorizontal: 24 },
  dTopText: { flex: 1, gap: 12, justifyContent: 'center' },
  dPadded: { paddingHorizontal: 24, gap: 16 },
  dTabs: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8 },
  dFacts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, padding: 16, borderRadius: Radius.lg },
  dMainButton: { flex: 1.5 },
  dSideButton: { flex: 1 },
  hero: {
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 24,
    paddingBottom: 28,
    borderBottomLeftRadius: Radius.xl,
    borderBottomRightRadius: Radius.xl,
  },
  heroButton: { alignSelf: 'stretch' },
  heroTitles: { gap: 12, alignItems: 'center' },
  heroChips: { flexDirection: 'row', gap: 8 },
  detailsContent: { padding: 20, gap: 14 },
  availability: { padding: 16, borderRadius: Radius.lg, gap: 14 },
  availabilityHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  fact: { width: '50%', gap: 6, paddingRight: 8 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderRadius: Radius.lg },
  actionBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
  },
  // profile
  profile: { gap: 20 },
  profileHero: { alignItems: 'center', gap: 10, padding: 24, borderRadius: Radius.xl },
  avatar: { marginBottom: 6 },
  profileBadge: { marginTop: 4 },
  menu: { borderRadius: Radius.lg, overflow: 'hidden' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  menuLabel: { flex: 1 },
});
