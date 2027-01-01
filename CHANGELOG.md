# Changelog

Each version lists what changed for people who use or run Songfed. While the number starts with 0, anything can still change between versions. Back up before you update.

## Not released yet

The database is updated by itself when Songfed starts.

### New

- Every server has a privacy policy, linked at the bottom of the pages, in the menu and on the sign-up page. It starts as a standard text that describes what Songfed stores. **Read it after you update, because your visitors see it right away.** Admins change it under Server settings, Privacy policy.
- Terms for people who sign up. There are none until an admin publishes them under Server settings, Terms, where a standard text is ready to start from. From then on, new people must agree to them, also through the API (`acceptTerms`).

### Fixed

- New tracks and comments reach followers faster when they are on many different servers
- A new track is published and announced to other servers even when Songfed stops or fails at the wrong moment
- When someone's account on another server is deleted, other servers are told that the answers to their comments are gone too

## 0.3.0 (2026-12-31)

The database is updated by itself when Songfed starts.

### New

- Statistics for artists: plays per day, and which tracks were played most, in the last 7, 30 or 90 days or 52 weeks. Open it from your account menu or from the menu of one of your tracks. Only you see it. Plays are counted by day from the moment a server has this version, so it starts empty. Nothing about who listened is kept.
- Mute someone from the menu on their profile. Follows stay as they are, but the person no longer shows up in your feed, charts, comments and notifications. They aren't told.
- Links on a profile get a check mark when the page links back with `rel="me"`, as on Mastodon. The profile settings have the code for your page. Marks are checked again when someone opens the profile, at most once a day.
- Follow, like or comment with an account on another server: type its handle on the sign-in page, and your own server opens the profile or track. People here can do the same on Mastodon.
- Bring the people you follow from Mastodon or another Songfed server as a CSV file, and take them with you the same way. It is under "Follows" in the settings.
- Admins can import and export the list of blocked servers, in Mastodon's format

### Changed

- In the profile settings, the banner is now under the picture, in line with the other fields

### Fixed

- The name, picture and links of someone on another server are now also brought up to date when nobody here follows them: when someone who is signed in opens their profile, at most once a day

## 0.2.0 (2026-12-30)

If you run 0.1, please update: this version closes two privacy leaks. The database is updated by itself when Songfed starts.

### Security and privacy

- Comments on an unlisted track, and reposts of it that were taken back, no longer tell followers on other servers its address
- A notification no longer shows the title and description of a track that became private
- Another server can no longer hold up emails and other work with slow answers or a list that never ends

### New

- Follow channels on PeerTube: their videos show up as tracks and play only the sound, with a link to the video
- Searching for someone's full handle, or a link, on another server now finds them at once, without pressing "Look it up"
- Opening the profile of someone on another server while signed in now also brings their newest tracks, at most once a day, or every few minutes while there are none
- Admins can hide the server's name next to the logo, for logos that already contain it

### Fixed

- A server's own primary color now also shows in the lower half of the waveform
- A person looked up twice at the same moment could disappear from the server for good
- One track that can't be read no longer keeps the other older tracks of a person away
- Looking up a video on a server that isn't answering now says so, instead of showing an internal error
- Firefox showed a much too short length for videos from PeerTube, and couldn't jump ahead in them

## 0.1.0 (2026-12-29)

The first release, and an early one. It works and is tested, but few people have used it yet.

### For musicians and listeners

- Upload MP3, WAV, FLAC, OGG, Opus, M4A and AIFF files, with a waveform drawn from the audio
- Comments pinned to a second of a track, also when they come from another server
- Public, unlisted and private tracks, and playlists
- Likes, reposts, follows, a feed, search, trending and notifications
- RSS feeds for artists and playlists, which podcast apps can play
- A player for other websites, with oEmbed

### Between servers

- Follow people on other Songfed servers. Their tracks, comments, likes and reposts arrive on yours
- People on Mastodon can follow artists, play, favourite, boost and reply. A reply that starts with a time, such as `1:12`, is pinned to that second
- GoToSocial and Funkwhale work in part: [what works with which server](docs/FEDERATION.md)

### For people who run a server

- Set up with [Docker Compose](docs/SELF_HOSTING.md) and ready-made images for x86 and ARM, or on [Debian without Docker](docs/DEBIAN.md)
- Your own name, logo, description and primary color
- Reports, suspensions, and blocks for people and whole servers
- Audio on the local disk or in S3-compatible storage
- A [documented API](docs/API.md)

### Known limits

- English only. The app is ready for [translations](docs/TRANSLATING.md)
- No email or phone notifications, and no mobile app. The website works on phones
- You can't move an account and its followers to another server yet
- Playlists stay on their own server
- A track that you make private and then public again does not come back on Mastodon
