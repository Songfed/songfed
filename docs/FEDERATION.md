# Federation: what works with which server

Tested on 29 December 2026 on a private network with real servers in their production setup, HTTPS and signatures included.

|                                     | Songfed          | Mastodon 5.0.4   | GoToSocial 0.22.6   | Funkwhale 2.0.18     |
| ----------------------------------- | ---------------- | ---------------- | ------------------- | -------------------- |
| Find people here, and find theirs   | Yes              | Yes              | Yes                 | Yes                  |
| Follow people here                  | Yes              | Yes              | Yes                 | No (1)               |
| Follow people there                 | Yes              | Yes              | Yes                 | Channels (2)         |
| Tracks from here show there         | Yes, with player | Yes, with player | No (3)              | No (1)               |
| Their audio shows here              | Yes              | Posts with audio | Posts with audio    | Channel uploads (4)  |
| Likes, reposts, comments, deletions | Yes              | Yes              | Yes, on their posts | Deletions from there |

1. Funkwhale only takes music from its own kind of account, the channel.
2. People on Funkwhale who are not channels have to approve a follow. Until then the follow shows as requested here.
3. GoToSocial does not support `Audio` objects, so it can't show a track.
4. Playing needs the Funkwhale server to allow listening without an account ("API requires authentication" switched off there). Otherwise only the title and picture show.

## PeerTube

Follow a PeerTube channel and its videos become tracks here. Only the sound plays, and the track links to the video.

- Newer PeerTube servers can keep the sound in a file of its own, and that is what plays. Without one, the smallest video file with sound plays, so a listener downloads some picture too.
- Drawing the waveform downloads that file once, unless it is over 200 MB. An hour of music is often around 100 MB. `REMOTE_WAVEFORMS=false` turns this off for all tracks from other servers.
- Follow the channel rather than the account. The videos of an account you follow show as its reposts, and only from then on.
- Live streams don't show. Neither do text and image posts from any server.

Finding a channel, its older videos and playing them was tested with a public PeerTube server. New, changed and deleted videos were tested only with a stand-in that sends the same messages. Likes and comments sent to PeerTube are untested.

## Comments at a moment in the track

A comment pinned to a moment goes out as a reply that starts with the time, linked to that moment. Another Songfed server reads the link and pins the comment to the same second. People elsewhere see the time and the words.

It works from there too. A reply that starts with a time, such as `1:12 love this`, is pinned to that second and the time is taken out of the text. `1:12`, `62:03` and `1:02:03` all work. The time may also stand on a line of its own after the mention. A time later in the reply, one in brackets or after an `@`, a time of day such as `1:12 pm`, or a time past the end of the track changes nothing.

## Accounts, links and lists

- **Act from another server.** Someone with an account elsewhere can type its handle on the sign-in page here, and goes on at their own server. It works when that server offers this in WebFinger, as Mastodon does. The other way round, `/authorize_interaction` opens the person or track here.
- **Verified links.** A link on a profile gets a check mark when that page links back to the profile with `rel="me"`. Each server checks for itself. A link is checked when its owner saves their profile, and again when someone who is signed in opens it, at most once a day. A page that sends visitors on to another site gets no mark, and a page that doesn't answer for two weeks loses its mark.
- **Who you follow.** The CSV file has the same columns as Mastodon's. Up to 5,000 accounts can be followed from one file, five files a day. Songfed doesn't use the columns about boosts, new posts and languages.
- **Muting** stays on this server. Nobody else learns of it.

All of this was tested between Songfed servers. With a real Mastodon 5.0.4, each server found the right address on the other for a handle typed there, check marks appeared on both sides, and lists of follows went both ways. Not tried with Mastodon: pressing Follow at the end of that path, opening a track that way, and lists of blocked servers.

## What other servers see

- Audio and pictures from other servers are not copied. Your visitors' browsers load them from the server they come from, which sees the visitor's IP address.
- A deletion is a request. A server that is offline for days or ignores it may keep a copy.
- Making a track private deletes it on other servers. Mastodon never takes back something that was deleted, so after you make the track public again it does not return there. Upload it as a new track instead. Other Songfed servers do show it again.
- Unlisted tracks are never sent to followers. Someone who opens the link on another server can still see them.
