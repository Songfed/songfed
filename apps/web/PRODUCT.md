# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
delegated: React 19 with React Router 8 in framework mode (server rendered), TypeScript, plain CSS with design tokens. Chosen so public track and profile pages arrive as complete HTML for search engines, AI crawlers and link previews, while the player keeps playing across client-side navigation. (The user fixed TypeScript for the backend and left the frontend stack open.)

## Users
- Musicians, podcasters and labels who publish audio and want it to live on a server they or people they trust run. (inferred from the brief)
- Listeners who follow artists on this server and on other ActivityPub servers from one account. (inferred)
- Visitors without an account who open a shared link and want to press play. (inferred)
- Server admins, who need the instance name and rules shown, not the software's marketing. (inferred)

## Product Purpose
An open source audio sharing platform with the familiar SoundCloud workflow (publish, stream, comment on the waveform, repost, follow) that federates over ActivityPub. Success: someone fluent in SoundCloud can use it with no instruction, and a follow, like or comment crosses servers without the person having to understand federation.

## Positioning
The same audio social network, without one company owning it: every server is a full home, and people on different servers follow and hear each other.

## Operating Context
Long listening sessions with the tab in the background, short visits from shared links, uploads from a desktop, listening on phones.

## Capabilities and Constraints
- Waveform player, persistent player bar, feed, discover, search, profiles, track pages, playlists, library, upload, timed comments, likes, reposts, follows, notifications, settings.
- Remote people and tracks are first-class and always show their full handle and home server.
- Product name is not decided. It lives only in `app/config/brand.ts` and the web manifest.
- The API is owned by the backend; the UI speaks HTTP to it only.

## Brand Commitments
- The user asked, verbatim: "it should looks like soundcloud". Layout, hierarchy and interaction follow SoundCloud's conventions.
- No SoundCloud name, logo, or assets. Own mark, own artwork.

## Evidence on Hand
None. No users, testimonials or numbers exist. All people, tracks and counts in `mock/` are synthetic and only served by the mock API.

## Product Principles
1. Press play first. Nothing sits between a visitor and the audio.
2. The waveform is the interface: seek, progress and conversation happen on it.
3. Federation is visible as a place, not as a protocol: show the home server, never ask people to know what ActivityPub is.
4. The music never stops because you navigated.
5. No dead ends: every empty, failed or remote state offers the next step.

## Accessibility & Inclusion
WCAG 2.2 AA (assumed target). Full keyboard control of the player, visible focus, reduced motion support.
