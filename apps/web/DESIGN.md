---
name: Songfed
description: SoundCloud's interface, played straight, for the open web
colors:
  signal-vermilion: "#ff4a1c"
  vermilion-ink: "#c42f07"
  vermilion-ink-dark: "#ff7a57"
  vermilion-fill: "#cf3208"
  tape-black: "#111010"
  paper: "#ffffff"
  paper-dark: "#131211"
  surface: "#f5f4f3"
  surface-dark: "#1d1b1a"
  line: "#e3e1df"
  line-dark: "#33302e"
  line-button: "#bcb6b1"
  line-button-dark: "#5a5450"
  ink: "#161413"
  ink-dark: "#f4f2f0"
  ink-quiet: "#64605d"
  ink-quiet-dark: "#a8a29e"
  wave: "#968f8a"
  wave-dark: "#77706b"
  danger: "#b3123a"
  danger-dark: "#ff7d97"
typography:
  display:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "2.75rem"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.2
  body:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Overpass, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1
rounded:
  base: "3px"
  floating: "6px"
  tag: "12px"
spacing:
  gutter: "24px"
  gutter-phone: "16px"
  column-gap: "30px"
components:
  button-solid:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.base}"
  button-light:
    backgroundColor: "#f4f2f0"
    textColor: "{colors.ink}"
    rounded: "{rounded.base}"
  play-button:
    backgroundColor: "{colors.signal-vermilion}"
    textColor: "#ffffff"
    size: "40px"
  title-label:
    backgroundColor: "{colors.tape-black}"
    textColor: "#f4f2f0"
---

# Design System: Songfed

## Overview

**Creative North Star: "The Record Shop Counter"**

Someone who knows SoundCloud should be at home in a second: a black bar on top, artwork on the left, a round orange play button, a waveform to click on, the player along the bottom. The interface is a counter. The records are what people came for, so the artwork and the sound carry the colour and everything around them stays black, white and quiet.

The page is flat paper with thin rules. It never turns into a dashboard of rounded cards, and it never explains itself where a play button would do.

**Key Characteristics:**
- The waveform is the largest and most colourful object wherever a track is the subject
- One vermilion, and it always means sound or something you did to it
- Square artwork, round people
- White on solid black labels over artwork
- Light and dark are equals and follow the device

## Colors

Black, white and warm greys, plus one hot vermilion. Everything else comes from the covers, including the soft gradients that stand in for missing ones.

### Primary
- **Signal Vermilion** (#ff4a1c): the play button, the played part of a waveform and the seek bar.
- **Vermilion Ink** (#c42f07 on light, #ff7a57 on dark): the same meaning in text and icons, where the bright tone would be too faint. Current track titles, likes, reposts, follows.
- **Vermilion Fill** (#cf3208): the unread count and text selection, where white text sits on it.

An admin can choose another colour for the whole server. `app/lib/accent.ts` then works out these tones from it: the play button keeps the exact colour, with a black glyph when white would be too faint, and lines and text move lighter or darker until they read in both themes. New parts use the tokens (`--play`, `--hot`, `--hot-text`, `--hot-fill` with `--on-hot`), never the hex values. Our own logo keeps its vermilion.

### Neutral
- **Tape Black** (#111010): the top bar and the labels over artwork, in both themes.
- **Paper** (#ffffff, #131211), **Surface** (#f5f4f3, #1d1b1a), **Line** (#e3e1df, #33302e), **Button Line** (#bcb6b1, #5a5450), **Ink** (#161413, #f4f2f0), **Quiet Ink** (#64605d, #a8a29e).

### Named Rules
**The Sound Only Rule.** Vermilion marks play, progress and what you liked, reposted or followed. Sign-up buttons, links and promotions never use it.

**The Cover Leads Rule.** Colour behind a track comes from its own artwork, enlarged, blurred and darkened to 34%, so white bars and text read on any cover and played bars still show on an orange one. A track without artwork gets a dark gradient of its cover's two hues.

**The Soft Gradient Rule.** Nothing is ever a grey tile, and nothing pretends to be artwork. A track without artwork gets a plain diagonal gradient between two neighbouring hues with one white music note in the middle, and no other drawing. The hue comes from the title, so the track looks the same on every server and after every reload. A playlist shows the covers of its first four tracks, or its first track's cover when it has fewer. People without a picture get their initial on their own hue. The code is `app/lib/cover.ts`.

## Typography

**Font:** Overpass, self-hosted, with system fonts behind it for scripts it lacks. It descends from the same highway lettering as Interstate, SoundCloud's typeface. Its line box is adjusted in `tokens.css` so text sits centred in labels and buttons.

### Hierarchy
- **Display** (800, 2.75rem, 1.05): the one line that greets signed-out visitors.
- **Headline** (700, 1.375rem): page and shelf headings. Titles on hero labels use 1.75rem at regular weight.
- **Title** (600, 1.125rem): track titles in feeds, section headings.
- **Body** (400, 0.9375rem, 1.45): descriptions and comments, at most about 70 characters wide.
- **Lead** (400, 1.0625rem): one introductory sentence under a display line.
- **Label** (600, 0.8125rem, or 0.875rem for controls that stand alone): buttons and tags. Counts and times are regular weight with tabular figures.

## Layout

A 1240px column with 24px gutters: main content and a 300px sidebar with a rule between them. The header is 48px, the player 56px and fixed to the bottom. Lists are rows divided by space or a thin line.

At 1080px the sidebar narrows to 260px. At 900px it moves below. At 760px gutters drop to 16px, the header navigation becomes a tab bar under the player, and controls grow to at least 36px.

## Elevation & Depth

Flat. Only things that really float have a shadow (`0 6px 20px -4px rgb(0 0 0 / 0.28)`): menus, dialogs, the queue and toasts.

## Shapes

Corners are 3px. Things that float or take a dropped file have 6px, and tags 12px. Artwork is square. People are round, except as the 20px markers along a waveform. The play button is the only round control.

## Components

### Waveform
The signature. Bars are 2px wide every 3px, 70% above the baseline and 30% reflected below in a fainter tone. Played bars are vermilion. Pointing previews the seek and a click seeks. It is a slider for keyboards and screen readers. On a track's page it is 168px tall (110px on phones) and rises from its baseline once when the page opens.

### Play button
A vermilion disc with a white glyph: 64px in a hero, 40px in a feed row, 28px over small artwork, where it shows on hover, on focus, on touch screens and for the current track. It shows a spinner while loading.

### Title labels
Over artwork, titles, names and dates sit on solid Tape Black that follows each line of text.

### Buttons
Solid ink for the main action, outlined for the rest, light on dark bars and heroes. Pressed social buttons take a vermilion outline and text. Destructive actions are crimson outlines and always ask first when they cannot be undone. Your own small removals, such as a comment, happen at once and can be undone for seven seconds.

### Server name
People from another server always show a globe and their server's name in quiet ink.

### Menus
Pages first, then settings, then leaving, with a thin line between the parts. The page someone is on is bold on a quiet fill, and the profile picture gets a white ring when it is the only way to that page. A choice such as the theme is one row with a small switch of icons, never a list of items, and it leaves the menu open.

### Player on other websites
A flat card with a thin line around it, 166px high: artwork on the left, a 44px play button, artist and title, and the 60px waveform with its comments. The server's logo and name stand at the top right. A playlist has its tracks below, 36px each. Under 480px the artwork shrinks to 56px and the waveform takes the full width.

### Plays chart
Columns that stand like the bars of a waveform: vermilion, because they are plays, at most 24px wide with a 3px top. Two thin lines and an axis, one line of text above the column that is pointed at, no box around it. Days that were not counted are hatched, never shown as zero. The same numbers are in a table below.

### Fields
Outlined with a 3:1 border, label above, hint or error below. An error names the problem and the way out.

## Do's and Don'ts

### Do:
- **Do** let artwork and waveforms carry the colour.
- **Do** keep the player running through every navigation.
- **Do** check new work in both themes, at 320px, and with the keyboard.
- **Do** say which server failed when something from another server does.

### Don't:
- **Don't** use vermilion for anything but sound and your own reactions to it.
- **Don't** put feed rows in cards, or round the artwork.
- **Don't** use SoundCloud's name, logo or images.
- **Don't** replace the solid black labels with gradients or glass.
