# Neon Shadow Fighters

A fast 2D fighting game for the browser. Two glowing shadow warriors face off on a rainy city rooftop. Play against the computer, a friend beside you, or a friend online.

![Kaze and Oni fighting on the rooftop](images/fight.png)

## Features

- **Two fighters:** Kaze is fast, with long combos and a wind blade that crosses the roof. Oni is slower and hits hard.
- **Super moves:** fill your power bar in the fight, then unleash it.
- **Three ways to play:** against the computer (easy, normal or hard), two players on one PC, or online.
- **Smooth online matches:** rollback netcode hides most of the internet delay.
- **Controllers:** supports Xbox, PlayStation and Switch style controllers, with menus and vibration.
- **Everything made by code:** the fighters, the city, the sounds and the music use no image or audio files.

## Play

Click **Code > Download ZIP** on this page, unzip it and open `index.html` in a modern browser. There is nothing to install.

## Controls

| Action | Player 1 | Player 2 | Xbox | PlayStation |
|---|---|---|---|---|
| Move, jump, crouch | W A S D | Arrow keys | Stick or D-pad | Stick or D-pad |
| Punch | F | J | X | □ |
| Kick | G | K | Y | △ |
| Special | H | L | B | ○ |
| Super (full power bar) | R | U | RB or RT | R1 or R2 |

- **Block:** hold away from your opponent. Crouch and hold away to block low kicks.
- **Easy combo:** punch, punch, kick, special.
- **Other keys:** P or Esc to pause, M for sound, V in the main menu for graphics quality.

## Play online

Online play uses a temporary [Cloudflare quick tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/), so nobody needs an account or router settings. Only the host needs this setup (Windows):

1. Install [Python 3](https://www.python.org/downloads/) and tick **Add python.exe to PATH**.
2. Download `cloudflared-windows-amd64.exe` from [Cloudflare's releases](https://github.com/cloudflare/cloudflared/releases/latest), rename it to `cloudflared.exe` and put it in the `tools` folder.
3. Double-click **Play online.bat**. After up to a minute, the game opens in your browser.
4. Choose **Online with a friend**, create a room, press **Copy invite link** and send it. Your friend only has to open the link.

The link changes every time and stops working when you close the launcher window. While it is open, anyone who has the link can open the game, so share it only with people you want to play with. The launcher sends out only the game files, nothing else on your PC.

Without the launcher, online rooms use the public [PeerJS](https://peerjs.com/) service and a direct connection between the two browsers. In that mode, the players' browsers can see each other's IP address.

## For developers

Plain JavaScript with no build step. The fight runs at a fixed 60 steps per second and gives the same result on both computers, which is what makes rollback possible.

| File | What it does |
|---|---|
| `js/fighters.js` | Poses, moves, damage and speed of each fighter |
| `js/sim.js` | Fight rules |
| `js/net.js` | Rollback and online connections |
| `js/ai.js` | Computer opponent |
| `js/figure.js`, `js/stage.js` | Drawing the fighters and the city |
| `js/audio.js` | Sounds and music |
| `js/gamepad.js` | Controllers |
| `js/main.js` | Menus, screen and game loop |
| `serve.py` | Online launcher |

Run the tests with [Node.js](https://nodejs.org/):

```
node tools/test.js
node tools/nettest.js
```

## Credits

Built with [Phaser 3](https://phaser.io/) and [PeerJS](https://peerjs.com/), both under the MIT License. Their licenses are in the `lib` folder.

Made by [ebiraam](https://github.com/ebiraam) with help from [Claude](https://claude.com/claude-code), an AI assistant by Anthropic.
