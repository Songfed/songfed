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

## Comments at a moment in the track

A comment pinned to a moment goes out as a reply that starts with the time, linked to that moment. Another Songfed server reads the link and pins the comment to the same second. People elsewhere see the time and the words.

It works from there too. A reply that starts with a time, such as `1:12 love this`, is pinned to that second and the time is taken out of the text. `1:12`, `62:03` and `1:02:03` all work. A time later in the reply, a time of day such as `1:12 pm`, or a time past the end of the track changes nothing.

## What other servers see

- Audio and pictures from other servers are not copied. Your visitors' browsers load them from the server they come from, which sees the visitor's IP address.
- A deletion is a request. A server that is offline for days or ignores it may keep a copy.
- Unlisted tracks are never sent to followers. Someone who opens the link on another server can still see them.
