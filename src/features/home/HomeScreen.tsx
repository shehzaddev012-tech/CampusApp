import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ArrowUpRight,
  Bell,
  BookMarked,
  BookOpen,
  Briefcase,
  CalendarDays,
  FileText,
  IdCard,
  Images,
  Megaphone,
  MessageCircle,
  PackageSearch,
  ScanLine,
  Search,
  Ticket,
  Users,
  UsersRound,
} from 'lucide-react-native';

import {
  UniversityLogo,
  FadeIn,
  IconButton,
  PressableScale,
  Screen,
  SectionHeader,
  Skeleton,
  Text,
} from '../../components/ui';
import type { IconType } from '../../components/ui';
import type { AppStackParamList, MainTabParamList } from '../../navigation/types';
import { featuredEvent, upcomingEvents, useEvents } from '../../store/eventStore';
import { sortFeed, useFeed } from '../../store/feedStore';
import { selectUnreadCount, useNotifications } from '../../store/notificationStore';
import { useSession } from '../../store/sessionStore';
import { PALETTE, radius, useTheme } from '../../theme';
import { firstName, greeting } from '../../utils/comingSoon';
import { EventRailCard, FeaturedEventCard } from '../events/EventCard';
import { KindFilter, KindTabs } from '../feed/KindTabs';
import { StoriesRail } from '../stories/StoriesRail';
import { UpdateRow } from './UpdateRow';

const HOME_UPDATES = 4;

export function HomeScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const stack = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const user = useSession(s => s.user);
  const isGate = useSession(s => s.membership?.role) === 'security';
  const university = useSession(s => s.university);
  const membership = useSession(s => s.membership);
  const posts = useFeed(s => s.posts);
  const feedStatus = useFeed(s => s.status);
  const unread = useNotifications(selectUnreadCount);
  const events = useEvents(s => s.events);
  const eventStatus = useEvents(s => s.status);
  const featured = useMemo(() => featuredEvent(events), [events]);
  const railEvents = useMemo(
    () => upcomingEvents(events).filter(e => e.id !== featured?.id).slice(0, 6),
    [events, featured],
  );
  const thisWeek = useMemo(
    () => upcomingEvents(events).filter(e => e.startsAt < Date.now() + 7 * 24 * 3_600_000).length,
    [events],
  );
  const [filter, setFilter] = useState<KindFilter>('all');
  const { width } = useWindowDimensions();
  // Both mosaic rows share the same column split so their edges line up.
  const colA = Math.round((width - 40 - 12) * 0.54);
  const colB = width - 40 - 12 - colA;

  const updates = useMemo(
    () => sortFeed(posts).filter(p => filter === 'all' || p.kind === filter).slice(0, HOME_UPDATES),
    [posts, filter],
  );

  return (
    <Screen scroll tabScreen>
      {/* Header: university identity, notifications, profile */}
      <View style={styles.header}>
        <UniversityLogo size={40} />
        <View style={styles.headerText}>
          <Text variant="overline" color="textSecondary">
            {(university?.fullName ?? 'Your campus').toUpperCase()}
          </Text>
          <Text variant="smallStrong" numberOfLines={1}>
            {membershipLine(membership?.department)}
          </Text>
        </View>
        <IconButton icon={Search} onPress={() => stack.navigate('Search')} accessibilityLabel="Search" />
        <View style={styles.bellGap}>
          <IconButton icon={MessageCircle} onPress={() => stack.navigate('Chats')} accessibilityLabel="Messages" />
        </View>
        <View style={styles.bellGap}>
          <IconButton
            icon={Bell}
            dot={unread > 0}
            onPress={() => stack.navigate('Notifications')}
            accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
          />
        </View>
      </View>

      {/* Campus stories (24 hours) */}
      <StoriesRail />

      {/* Hero */}
      <FadeIn>
        <Text variant="hero">
          {greeting()},{'\n'}
          <Text variant="hero" style={{ backgroundColor: colors.primary, color: PALETTE.ink }}>
            {firstName(user?.uid === 'offline' ? '' : user?.name)}
          </Text>
        </Text>
        <Text variant="bodyLg" color="textSecondary" style={styles.heroSub}>
          {summaryLine(thisWeek, unread)}
        </Text>
      </FadeIn>

      {featured ? (
        <FadeIn key={featured.id} delay={120} style={styles.featured}>
          <FeaturedEventCard event={featured} />
        </FadeIn>
      ) : eventStatus !== 'ready' ? (
        // While events are still loading, hold the place of the featured card instead of leaving a blank gap.
        <View style={styles.featured}>
          <Skeleton height={420} radius={12} />
        </View>
      ) : (
        <View style={styles.featured} />
      )}

      {/* What's happening */}
      {railEvents.length > 0 ? (
        <>
          <SectionHeader
            eyebrow="Coming up"
            title="What's happening"
            actionLabel="All events"
            onAction={() => navigation.navigate('Events')}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.rail}
            contentContainerStyle={styles.railContent}>
            {railEvents.map(e => (
              <EventRailCard key={e.id} event={e} />
            ))}
          </ScrollView>
        </>
      ) : null}

      {/* Campus updates: notices come before shortcuts, they are what students open the app for */}
      <SectionHeader
        eyebrow="Latest"
        title="Campus updates"
        actionLabel="See all"
        onAction={() => stack.navigate('Feed')}
      />
      <KindTabs value={filter} onChange={setFilter} />
      <View style={styles.updates}>
        {feedStatus === 'loading' ? (
          <View style={styles.skeletons}>
            {[0, 1, 2].map(i => (
              <Skeleton key={i} height={86} radius={16} />
            ))}
          </View>
        ) : updates.length === 0 ? (
          <Text variant="body" color="textSecondary" style={styles.noUpdates}>
            Nothing here yet.
          </Text>
        ) : (
          updates.map((p, i) => (
            <UpdateRow
              key={p.id}
              post={p}
              last={i === updates.length - 1}
              onPress={() => stack.navigate('PostDetail', { postId: p.id })}
            />
          ))
        )}
      </View>

      {/* Quick access: one green tile, one ink tile, the rest quiet */}
      <SectionHeader eyebrow="Jump to" title="Quick access" />
      <View style={styles.mosaic}>
        <View style={styles.mosaicTop}>
          <Tile
            style={{ width: colA }}
            bg={colors.primary}
            fg={PALETTE.ink}
            icon={CalendarDays}
            title="Events"
            sub={`${thisWeek} this week`}
            onPress={() => navigation.navigate('Events')}
          />
          <View style={[styles.tileCol, { width: colB }]}>
            <Tile style={styles.tileSmall} bg={colors.inverse} fg={colors.onInverse} icon={UsersRound} title="Societies" compact onPress={() => navigation.navigate('Societies')} />
            <Tile style={styles.tileSmall} bg={colors.surfaceAlt} fg={colors.text} icon={Images} title="Photos" compact onPress={() => navigation.navigate('Photos')} />
          </View>
        </View>
        <View style={styles.mosaicBottom}>
          {isGate ? (
            // Gate staff scan at the door, so their shortcut is the scanner, not their own passes.
            <Tile style={{ width: colA }} bg={colors.surfaceAlt} fg={colors.text} icon={ScanLine} title="Gate scanner" compact onPress={() => stack.navigate('Scanner')} />
          ) : (
            <Tile style={{ width: colA }} bg={colors.surfaceAlt} fg={colors.text} icon={Ticket} title="Guest passes" compact onPress={() => stack.navigate('MyTickets')} />
          )}
          <Tile style={{ width: colB }} bg={colors.surfaceAlt} fg={colors.text} icon={Megaphone} title="Notices" compact onPress={() => stack.navigate('Feed')} />
        </View>
      </View>

      {/* Everything else, in one rail instead of two */}
      <SectionHeader eyebrow="More" title="On campus" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail} contentContainerStyle={styles.lifeRail}>
        <LifeCard tint={colors.coral} icon={PackageSearch} title="Lost & Found" sub="Find or post" onPress={() => stack.navigate('LostFound')} />
        <LifeCard tint={colors.sky} icon={IdCard} title="Student card" sub="Your digital ID" onPress={() => stack.navigate('StudentCard')} />
        <LifeCard tint={colors.lavender} icon={BookOpen} title="Notes" sub="Notes and past papers" onPress={() => stack.navigate('Notes')} />
        <LifeCard tint={colors.yellow} icon={BookMarked} title="Book market" sub="Buy and sell" onPress={() => stack.navigate('Books')} />
        <LifeCard tint={colors.primary} icon={Users} title="Study groups" sub="Study together" onPress={() => stack.navigate('Groups')} />
        <LifeCard tint={colors.sky} icon={Briefcase} title="Jobs" sub="Internships and jobs" onPress={() => stack.navigate('Jobs')} />
        <LifeCard tint={colors.coral} icon={FileText} title="My CV" sub="Build and share" onPress={() => stack.navigate('Cv')} />
      </ScrollView>
    </Screen>
  );
}

/** Quiet bordered card with one coloured icon: the colour marks the topic, not the whole card. */
function LifeCard({ tint, icon: Icon, title, sub, onPress }: { tint: string; icon: IconType; title: string; sub: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.97}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      style={[styles.lifeCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.lifeIcon, { backgroundColor: tint }]}>
        <Icon size={20} color={PALETTE.ink} strokeWidth={2.1} />
      </View>
      <View>
        <Text variant="cardTitle" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="small" color="textSecondary" numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </PressableScale>
  );
}

/** One honest line under the greeting: what is actually waiting for this student. */
function summaryLine(eventsThisWeek: number, unread: number): string {
  const parts: string[] = [];
  if (eventsThisWeek > 0) {
    parts.push(`${eventsThisWeek} ${eventsThisWeek === 1 ? 'event' : 'events'} this week`);
  }
  if (unread > 0) {
    parts.push(`${unread} unread`);
  }
  return parts.length ? parts.join(' · ') : 'Nothing new right now.';
}

function membershipLine(department?: string): string {
  if (department) {
    return department;
  }
  return 'Welcome back';
}

interface TileProps {
  bg: string;
  fg: string;
  icon: IconType;
  title: string;
  sub?: string;
  compact?: boolean;
  onPress: () => void;
  style?: object;
}

function Tile({ bg, fg, icon: Icon, title, sub, compact, onPress, style }: TileProps) {
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.97}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={[styles.tile, { backgroundColor: bg }, style]}>
      <View style={styles.tileTop}>
        <Icon size={compact ? 20 : 26} color={fg} strokeWidth={2} />
        <ArrowUpRight size={18} color={fg} strokeWidth={2.3} />
      </View>
      <View>
        <Text variant={compact ? 'cardTitle' : 'title2'} color={fg}>
          {title}
        </Text>
        {sub ? (
          <Text variant="small" color={fg} style={styles.tileSub}>
            {sub}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  lifeRail: { paddingHorizontal: 20, gap: 12 },
  lifeCard: { width: 164, height: 128, borderRadius: radius.xl, borderWidth: 1, padding: 16, justifyContent: 'space-between' },
  lifeIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 28 },
  headerText: { flex: 1, marginLeft: 12, marginRight: 8 },
  bellGap: { marginLeft: 8 },

  heroSub: { marginTop: 10 },
  featured: { marginTop: 24, marginBottom: 32 },

  rail: { marginHorizontal: -20, marginBottom: 36 },
  railContent: { paddingHorizontal: 20 },

  mosaic: { gap: 12, marginBottom: 36 },
  mosaicTop: { flexDirection: 'row', gap: 12, height: 184 },
  tileCol: { gap: 12 },
  tileSmall: { flex: 1 },
  mosaicBottom: { flexDirection: 'row', gap: 12, height: 84 },
  tile: { borderRadius: radius.xl, padding: 16, justifyContent: 'space-between' },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  tileSub: { opacity: 0.75, marginTop: 2 },

  updates: { marginTop: 8, marginBottom: 32 },
  skeletons: { gap: 12, marginTop: 8 },
  noUpdates: { paddingVertical: 24 },
});
