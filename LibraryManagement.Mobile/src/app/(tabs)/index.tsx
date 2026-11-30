import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { BookShelf } from '@/components/book-shelf';
import { Button } from '@/components/button';
import { CategoryChip, iconForCategory } from '@/components/category-chip';
import { FeaturedBookCard } from '@/components/featured-book-card';
import { RoleOverview } from '@/components/overview/role-overview';
import { StaffOverview } from '@/components/overview/staff-overview';
import { SearchBarButton } from '@/components/search-bar';
import { SectionHeader } from '@/components/section-header';
import { SkeletonCategoryChips, SkeletonFeaturedBook, SkeletonHomeHeader } from '@/components/skeleton/layouts';
import { ThemedText } from '@/components/themed-text';
import { Radius, Shadow } from '@/constants/theme';
import { useCategories } from '@/hooks/use-books';
import { useActiveLoans, useBorrow } from '@/hooks/use-loans';
import { useShelf } from '@/hooks/use-shelf';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/authStore';
import type { Book } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

// A pick from the available books that changes once a day; prefers books that have an introduction.
function pickFeatured(pool: Book[] | undefined): Book | undefined {
  if (!pool?.length) return undefined;
  const described = pool.filter((book) => book.previewIntroduction?.trim());
  const candidates = described.length ? described : pool;
  return candidates[Math.floor(Date.now() / 86_400_000) % candidates.length];
}

function Section({ index, children }: { index: number; children: React.ReactNode }) {
  return (
    <Animated.View entering={FadeInDown.delay(index * 70).duration(420)} style={styles.section}>
      {children}
    </Animated.View>
  );
}

function MemberHome() {
  const theme = useTheme();
  const user = useAuthStore((state) => state.user);
  const isMember = user?.role === 'Member';

  const categories = useCategories();
  const pool = useShelf('featured', { availableOnly: true }, 20);
  const available = useShelf('available', { availableOnly: true }, 10);
  const newest = useShelf('newest', { sort: 'newest' }, 10);
  const loans = useActiveLoans(isMember ? user?.userId : undefined);
  const borrow = useBorrow(user?.userId ?? 0);

  const featured = pickFeatured(pool.data);
  const alreadyBorrowed = featured ? loans.data?.some((loan) => loan.bookId === featured.bookId) : false;
  const canBorrowFeatured = isMember && !!featured && featured.availableCopies > 0 && !alreadyBorrowed;

  const openBook = useCallback((book: Book) => {
    router.push({ pathname: '/book/[id]', params: { id: String(book.bookId) } });
  }, []);

  const goExplore = (params: Record<string, string> = {}) => router.navigate({ pathname: '/explore', params });

  const queryClient = useQueryClient();
  const refreshing = pool.isRefetching || available.isRefetching || newest.isRefetching;
  const refresh = () => {
    void Promise.all([
      categories.refetch(),
      pool.refetch(),
      available.refetch(),
      newest.refetch(),
      queryClient.invalidateQueries({ queryKey: ['books', 'stats'] }),
      queryClient.invalidateQueries({ queryKey: ['users', 'counts'] }),
    ]);
  };

  const firstName = user?.fullName?.trim().split(/\s+/)[0] ?? 'reader';
  const initials = (user?.fullName ?? '?')
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.primary} />}>
        {!user ? (
          <SkeletonHomeHeader />
        ) : (
        <View style={styles.pad}>
          <AppHeader
            title={`${greeting()},\n${firstName}`}
            right={
              <Pressable
                onPress={() => router.navigate('/profile')}
                accessibilityRole="button"
                accessibilityLabel="Open your profile"
                style={[styles.avatar, Shadow.card, { backgroundColor: theme.primary }]}>
                <ThemedText type="bodyStrong" style={{ color: theme.onPrimary }}>
                  {initials}
                </ThemedText>
              </Pressable>
            }
          />
        </View>
        )}

        <View style={styles.pad}>
          <SearchBarButton onPress={() => goExplore({ focus: '1' })} />
        </View>

        {pool.isPending ? (
          <Section index={1}>
            <View style={styles.pad}>
              <SkeletonFeaturedBook />
            </View>
          </Section>
        ) : featured ? (
          <Section index={1}>
            <View style={styles.pad}>
              <FeaturedBookCard
                book={featured}
                onOpen={openBook}
                borrowing={borrow.isPending}
                onBorrow={
                  canBorrowFeatured
                    ? (book) =>
                        borrow.mutate(book.bookId, {
                          onSuccess: () => Alert.alert('Borrowed', `You borrowed "${book.title}".`),
                          onError: (error) => Alert.alert('Could not borrow the book', getApiErrorMessage(error)),
                        })
                    : undefined
                }
              />
            </View>
          </Section>
        ) : null}

        <Section index={2}>
          <View style={styles.pad}>
            <RoleOverview />
          </View>
        </Section>

        <Section index={3}>
          <View style={styles.pad}>
            <SectionHeader title="Discover categories" />
          </View>
          {categories.isPending ? (
            <SkeletonCategoryChips />
          ) : categories.isError ? (
            <View style={styles.pad}>
              <Button title="Retry loading categories" variant="secondary" compact onPress={() => categories.refetch()} />
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {categories.data?.map((category) => (
                <CategoryChip
                  key={category.categoryId}
                  label={category.categoryName}
                  icon={iconForCategory(category.categoryName)}
                  onPress={() => goExplore({ categoryId: String(category.categoryId) })}
                />
              ))}
            </ScrollView>
          )}
        </Section>

        <Section index={4}>
          <View style={styles.pad}>
            <SectionHeader
              title="Available now"
              subtitle="Ready to borrow today"
              onAction={() => goExplore({ available: '1' })}
            />
          </View>
          <BookShelf
            books={available.data}
            loading={available.isPending}
            error={available.isError}
            onRetry={() => available.refetch()}
            onOpen={openBook}
            emptyText="No books are available right now."
          />
        </Section>

        <Section index={5}>
          <View style={styles.pad}>
            <SectionHeader title="New arrivals" subtitle="Recently added to the library" onAction={() => goExplore({ sort: 'newest' })} />
          </View>
          <BookShelf
            books={newest.data}
            loading={newest.isPending}
            error={newest.isError}
            onRetry={() => newest.refetch()}
            onOpen={openBook}
            emptyText="No books have been added yet."
            showYear
          />
        </Section>

        <Section index={6}>
          <View style={[styles.pad]}>
            <View style={[styles.explore, { backgroundColor: theme.primarySoft }]}>
              <ThemedText type="heading">Keep exploring</ThemedText>
              <ThemedText themeColor="textSecondary">Browse the whole library, search by title or filter by author.</ThemedText>
              <Button title="Browse the catalog" icon="compass-outline" onPress={() => goExplore()} />
            </View>
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { paddingTop: 8, paddingBottom: 32, gap: 28 },
  pad: { paddingHorizontal: 20 },
  section: { gap: 14 },
  chips: { paddingHorizontal: 20, gap: 10 },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  explore: { padding: 20, borderRadius: Radius.xl, gap: 10 },
});

// Members see the discover screen; Admin and Librarian logins land on the Overview, like the web app.
export default function HomeScreen() {
  const role = useAuthStore((state) => state.user?.role);
  return role === 'Admin' || role === 'Librarian' ? <StaffOverview /> : <MemberHome />;
}
