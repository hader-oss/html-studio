# Changelog

## 2.3.2

- The Ask AI box no longer lists every edit. It says how many are not baked yet and what is waiting for the AI; undo and redo take you through the edits.
- The logo sits beside the name in the top bar, at every window width.
- The start card has one button. A second way to choose the file shows only when the browser's file window does not open.
- Fixed: the outline of the Ask AI box was cut off at its left and right sides.
- The slide number in the Ask AI panel is always written as a number.

## 2.3.1

- Fixed: in a deck with very long or broken code, deleting, moving or copying a slide could freeze the editor for several seconds. It no longer waits.
- What the slide finder reports about a deck is always shown as plain text.

## 2.3.0

- **HTML Studio is now LastPixel.** It is the same editor under a new name. Decks edited before, unsaved edits kept for recovery and requests copied from an older version all still work.
- The skill is now called **lastpixel**. If you added the earlier one, remove it once the new one is in.
- The editor file is now `lastpixel.html`, and backups are named `<deck>.before-lastpixel.html`.
- New logo: a slide and a hand made of pixels.

## 2.2.3

- New logo: a slide and a pointing hand, in the editor and the browser tab.

## 2.2.2

- Fixed: a request to the AI assistant to change a text now holds the text as you typed it. "R&D" arrived as "R&amp;D", and words around a line break ran together.
- Fixed: a deck script with an unusual end tag is read in full, so the note that a new sound or video could break the deck's timing is not missed.

## 2.2.1

- **The sign next to a number can be picked on its own.** Ctrl+click the "%" of "41%", the "$" of "$48M" or the "x" of "5x" (on touch: press and hold, then "Select only"), then drag its corner, or change its size, style or colour. The number keeps its own size and stays tied to the deck's data.
- **Parts stay in their box.** A small drag no longer takes a part out of the row, column or card it is in: it moves freely inside, stops at the edge, and comes out when you pull clearly further. Alt lets go at once.
- **Numbers a deck counts up** keep what you type. The deck wrote its old number again each time the slide was shown; now the number it counts up to changes too. A style on only a part of such a number, which the deck would wipe, is refused with the reason.
- The size box shows the size of the picked or selected words, not of their line. Ctrl+] and Ctrl+[ size those words too.
- Bold and italic can be taken off a few words of a bold or italic line; the rest keeps it.
- **Top bar.** When it is too narrow for all its buttons, the left end (up to the edit count; on a phone the logo and the slides button) and Bake stay where they are, and only the buttons between them slide. Bake is smaller on phones.
- **Text toolbar.** Always two rows that line up at both ends: font, size and style above, colour and layout below. The line spacing control is narrower, a long font name is shortened, and the toolbar keeps off pictures and shapes near the text.
- The colour bar under the slide is only as wide as its circles, and stays in the middle.
- The note about a deck's own code says "Only open decks you trust".
- A double-click on a sign such as "%" selects it, as it does a word.
- Fixed: text typed over the "%" of "41%" went into the number, and was lost where the deck fills that number in.
- Fixed: after a part of a line got its own size, the line was treated as a box, and after Bake a click no longer picked it whole.
- Fixed: on touch screens, dragging a small part with a finger could resize it.
- Fixed: sizing words again after giving them a colour started from the wrong size.

## 2.2.0

- **Whole or piece.** A click picks a whole line of text ("41%"); Ctrl+click or the right-click menu picks one piece of it. An outline shows what a click will pick.
- **Groups.** Ctrl+G keeps parts together: they are picked, moved, resized and deleted as one, and stay grouped after Bake. Ctrl+Shift+G ungroups. Groups can hold groups. The mark is one `data-group` attribute on each part.
- **Containers scale.** The corner of a card or bar scales everything in it. Shift changes only the box.
- **Align** edges, centres and middles, space parts evenly, and centre a part on the slide.
- **Sizes for selected words.** A- and A+ work on the words selected while typing.
- Fixed: after a click on the empty slide, the next click could pick nothing.
- Parts a deck shows one click at a time are now visible while you edit. Preview and Present keep the clicks.
- Slide thumbnails now show drawings that several slides share.
- **Numbers from the deck's data** ("41" in "41%") are picked with their line but typed in alone, so they stay tied to the data.
- **Duplicate** copies a whole group, as a group of its own, in one step.
- Fixed: a copy of a grouped part kept its group mark in the file after Ungroup.
- Fixed: after undoing and redoing typing, later moves inside that line could show in the wrong place until the slide was drawn again.
- Fixed: on touch screens a slow drag could open the menu halfway. A second finger, or Esc, now cancels a group drag cleanly.
- On touch screens: press and hold a part, then "Select more parts...", to pick several.

## 2.1.0

- **Text handles.** The corner scales the text with its box, both ways, and keeps the line breaks. The side handle wraps the text again and the box follows its height; a word is never cut. The bottom handle makes the text fill the box. The size shows live.
- Pictures and videos keep their shape at the corner.
- A part that grows past the edge of the slide says so.
- Fixed: narrowing a paragraph was refused when its text wrapped onto more lines.
- Fixed: a drag started right after another could take back the first one.

## 2.0.1

- Colours written as `oklch()`, `lab()` or `color()` show in the colour strip and can be changed.
- Slides keep one name on and off screen, and words around a line break stay apart.
- The slide no longer jumps when a status message takes two lines.
- The edit list names the slide an action was about.
- Headings in page-style documents can be dragged.
- A hidden control character no longer ships in the skill.
- Five small security fixes.
- The note about a deck's own code is a yellow sticky note at the top of the canvas, not a second line in the status bar.
