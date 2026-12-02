'use client';

import { usePathname } from 'next/navigation';
import { AppHeader } from '@/components/layout/AppHeader';
import type { HeaderNotifications, HeaderSession } from '@/components/layout/headerTypes';
import { useProfile } from '@/components/ProfileProvider';
import { usePresence } from '@/components/PresenceProvider';
import { loadBrowserClient } from '@/lib/supabase/lazyClient';
import { useNotifications, type NotificationError } from '../hooks/useNotifications';
import { HEADER_ROUTES, hidesAppHeader, logoHref, navStateFor } from '../navLinks';
import { toHeaderNotification } from '../notificationView';
import type { NavProfile } from '../types';
import type { Viewer } from '@/types/viewer';
import { signOutEverywhere } from '@/features/auth/signOut';
import { fullPageLoad } from '@/features/auth/signup';

const DEFAULT_RAPID_RATING = 1200;

const ERROR_TEXT: Record<Exclude<NotificationError, null>, string> = {
    load: 'Could not load notifications.',
    'mark-read': 'Could not mark notifications read. Try again.',
};

function useHeaderNotifications(userId: string | undefined): HeaderNotifications {
    const notifs = useNotifications(userId);
    // Ages ("2m ago") are computed per render; the list re-renders whenever it is opened or changes.
    const now = Date.now();
    return {
        items: notifs.notifications.map((n) => toHeaderNotification(n, now)),
        loading: notifs.loading,
        loadError: notifs.error === 'load' ? ERROR_TEXT.load : null,
        markReadError: notifs.error === 'mark-read' ? ERROR_TEXT['mark-read'] : null,
        hasUnread: notifs.hasUnread,
        onOpen: () => void notifs.load(),
        onMarkAllRead: () => void notifs.markAllRead(),
    };
}

const userView = (profile: NavProfile) => {
    const name = profile.display_name || profile.username;
    return {
        name,
        id: profile.id,
        avatarUrl: profile.avatar_url,
        ratingLabel: `${Math.round(profile.rating_rapid ?? DEFAULT_RAPID_RATING)} rapid`,
        profileHref: `/profile/${profile.username}`,
    };
};

/**
 * Wires the presentational AppHeader to the real data: profile/session (ProfileProvider),
 * online count (PresenceProvider), notifications (API) and sign out. Incoming challenges are
 * ChallengeListener's. Not shown on the live game screen (Game.dc.html has no header), nor on
 * the landing page, which renders a SeededAppHeader itself.
 */
export default function AppHeaderContainer({ signedIn = false }: { signedIn?: boolean }) {
    const pathname = usePathname();
    return hidesAppHeader(pathname) ? null : <ConnectedAppHeader pathname={pathname} signedIn={signedIn} />;
}

/**
 * The header of a page that resolved its viewer on the server (the landing): until
 * ProfileProvider has loaded, it shows that viewer instead of the loading placeholder, so the
 * first paint already has the right right-hand cluster and nothing shifts when the client catches up.
 */
export function SeededAppHeader({ viewer }: { viewer: Viewer }) {
    const pathname = usePathname();
    return <ConnectedAppHeader pathname={pathname} seed={viewer} signedIn={viewer.status === 'signed-in'} />;
}

/** The profile to show: the provider's once it has loaded, else the server's view of the viewer. */
function useHeaderProfile(seed: Viewer | undefined): { profile: NavProfile | null; loading: boolean } {
    const { profile, loading } = useProfile();
    if (!loading || !seed || seed.status === 'unknown') return { profile, loading };
    return { profile: seed.status === 'signed-in' ? seed.profile : null, loading: false };
}

interface ConnectedProps {
    pathname: string;
    seed?: Viewer;
    /** The server's session check for this request (ADR 0022): picks where the logo links. */
    signedIn: boolean;
}

function ConnectedAppHeader({ pathname, seed, signedIn }: ConnectedProps) {
    const { profile, loading } = useHeaderProfile(seed);
    const { onlineCount } = usePresence();
    const notifications = useHeaderNotifications(profile?.id);

    // A full page load, not router.push: the router cache still holds signed-in renders (ADR 0005).
    const signOut = async () => {
        await signOutEverywhere((await loadBrowserClient()).auth);
        fullPageLoad(new URL('/', window.location.origin).href);
    };

    let session: HeaderSession = { status: 'guest' };
    if (loading) session = { status: 'loading' };
    else if (profile)
        session = { status: 'signed-in', user: userView(profile), notifications, onSignOut: () => void signOut() };

    const routes = { ...HEADER_ROUTES, home: logoHref(signedIn, loading, profile !== null) };
    return <AppHeader nav={navStateFor(pathname)} routes={routes} session={session} onlineCount={onlineCount} />;
}
