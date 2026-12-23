![LastPixel. Vibe code it. Then just edit it. Stop prompting for pixels.](docs/media/lastpixel-hero.svg)

**Take creative control right on the slide.** Drag a title into place, fix a number or change a colour across your HTML deck. No more waiting for AI to finish.

<p align="center">
  <a href="https://github.com/hader-oss/lastpixel/releases/latest/download/lastpixel-claude-skill.zip"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/button-claude-dark.svg"><img src="docs/media/button-claude-light.svg" alt="Download for Claude"></picture></a>
  <a href="https://github.com/hader-oss/lastpixel/releases/latest/download/lastpixel-codex-skill.zip"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/button-codex-dark.svg"><img src="docs/media/button-codex-light.svg" alt="Download for Codex"></picture></a>
  <a href="https://github.com/hader-oss/lastpixel/releases/latest/download/lastpixel.html"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/button-editor-dark.svg"><img src="docs/media/button-editor-light.svg" alt="Download the editor"></picture></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/numbers-dark.svg">
  <img src="docs/media/numbers-light.svg" alt="About 99% faster than Claude (I hope). 0 AI tokens per manual edit.">
</picture>

https://github.com/user-attachments/assets/baa88138-937b-4017-a182-ae97725c3847

## Ways to edit

### Move a whole layout together

Shift-click the parts you want, then press **Group**. Move, resize or align them together.

![Two parts of a slide grouped, with the Ungroup and Align bar above them](docs/media/group-parts.jpg)

### Change your brand colour across the deck

Pick a colour on the slide. Replace it on that slide or across the whole presentation.

![The colour panel, with the choice of this slide or the whole deck](docs/media/change-a-colour.jpg)

### Rearrange the story

Add text and pictures, resize a headline, or copy, delete and reorder whole slides.

![A slide open in LastPixel with its title selected](docs/media/edit-on-the-slide.jpg)

### Work in the dark

Switch to dark mode while you work. Your slides keep their own colours.

![LastPixel in dark mode](docs/media/dark-mode.jpg)

## Ready for the meeting

- **Fix it before the meeting.** Double-click a figure and type the new one. Press **Present** to see it full screen, even before saving.
- **Keep the HTML.** Press **Bake** to save your changes into the deck. Share the file with anyone who has a browser. They don't need LastPixel.
- **Bring AI back for the bigger changes.** Want to turn one crowded slide into three? LastPixel prepares a request you can paste into Claude or Codex.

![The deck shown full screen](docs/media/present.jpg)

## Get started

- **Claude:** [download the zip](https://github.com/hader-oss/lastpixel/releases/latest/download/lastpixel-claude-skill.zip), drag it into a chat and say *"Install this skill."* Then press **Save plugin**.
- **Codex:** [download the zip](https://github.com/hader-oss/lastpixel/releases/latest/download/lastpixel-codex-skill.zip), drag it in and say *"Install this skill in my .agents/skills folder."*
- **Just the editor:** [download the file](https://github.com/hader-oss/lastpixel/releases/latest/download/lastpixel.html) and open it in Edge or Chrome.

With Claude or Codex, drag in your deck and say: *"Let me edit this deck in LastPixel."*

<details>
<summary>Add the skill by hand instead</summary>

**Claude:** open **Customize**, then **Skills** (or **Plugins**). Choose **Add**, then **Upload skill** (or **Upload plugin**), and drop in the zip. If there's no upload option, your organisation may have turned it off.

**Codex:** unzip the download and move the `lastpixel` folder into `.agents/skills` in your user folder. Restart Codex if the skill doesn't show up.

In both, the skill is listed as **lastpixel**.

</details>

## Good to know

- **Bring a single, self-contained HTML deck.** PowerPoint, Keynote and PDF files aren't supported.
- **The standalone editor runs locally.** Open it in Chrome or Edge. No install, server or account required. LastPixel itself sends nothing off your computer.
- **Only open decks you trust.** A deck can run its own code and make network requests. Anything you share with Claude or Codex is subject to that service's terms.
- **Keep a backup.** The first time you save to the original file, LastPixel offers to keep a copy. In Firefox and Safari, saving downloads an edited copy.

## More

- [What's new](CHANGELOG.md)
- [Technical notes](docs/TECHNICAL.md)
- [Report a security problem](SECURITY.md)
- Free to use under the [MIT licence](LICENSE)

Made by Malik.

*The film and pictures show a fictional company with sample data.*
