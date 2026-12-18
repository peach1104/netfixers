# NetFixers

**Fix a company's network, one TCP/IP layer at a time.**

NetFixers is a browser-based troubleshooting game for networking students and CCNA beginners. You play a junior network technician at a fictional company, **NovaTech**. Each incident hands you a broken network in Cisco Packet Tracer. You investigate, find the fault, fix it, and enter the validation codes Packet Tracer gives you to track your progress on the website.

**Play it:** https://peach1104.github.io/netfixers/

## Who it's for

- Students taking an introductory networking course (CCNA 1 level)
- Anyone who wants practice finding faults with evidence instead of guessing
- Instructors looking for ready-made troubleshooting labs

## What you need

- A web browser (any current Chrome, Edge, Firefox or Safari)
- [Cisco Packet Tracer](https://www.netacad.com/courses/packet-tracer) (free with a Cisco Networking Academy account). The lab files were made with version 9.0.
- No other install and no account on the game itself

## How it works

1. **Open the dashboard.** It shows the four TCP/IP layers and the open incident.
2. **Read the ticket.** Each incident has a short story, the affected devices, objectives and the starting topology.
3. **Download the lab** (`.pka` file) and open it in Packet Tracer.
4. **Investigate and fix.** Collect evidence first (`show` commands, `ipconfig`, `ping`), then correct only what is wrong.
5. **Enter the codes.** Packet Tracer shows a code at each checkpoint. Type each one on the incident page to record your progress.
6. **Read the debrief.** Reaching 100% closes the incident and explains what went wrong and why.

Stuck? Each incident has three hints that unlock one at a time. They start with where to look and never give the answer outright.

## The labs

| Layer | Incident | Topic | Checkpoints | Status |
| --- | --- | --- | --- | --- |
| 1. Network Access | #001 The Broken Link | Ethernet cabling and interface status | 0%, 33%, 67%, 100% | Available |
| 2. Internet | #002 The New Department | IPv4 addressing, masks, gateways and DNS | 0%, 25%, 50%, 75%, 100% | Available after Lab 1 |
| 3. Transport | Coming in CEIT 436 | | | Locked |
| 4. Application | Coming in CEIT 436 | | | Locked |

The labs build on each other, so Lab 2 opens once Lab 1 is restored. Your overall score is the average across the available labs.

## Good to know

- **Progress is saved in your browser** on your own device. It stays there between visits, but clearing your browser data resets it, and it does not follow you to another device or browser.
- **The 0% code** marks a lab as started. It doesn't add progress.
- **Codes ignore capital letters and spaces.** Progress never goes down if you enter an earlier code again.
- **Mobile:** the site works on a phone, but the labs themselves need Packet Tracer on a computer.

## The team

NetFixers was built by **Project Hunters** (Group 01) for CEIT 435:

- Arzu Topaloğlu: coordinator, Layer 1 topology and testing
- Zeynep Sümeyra Yıldırım: content, scenarios and documentation
- Ömer Ali Sarikol: web development and technical lead

Questions or feedback: netfixers.ceit435@gmail.com

## Run it yourself

The site is plain HTML, CSS and JavaScript with no build step, but it has to be served over HTTP (opening the files directly won't work):

```
git clone https://github.com/peach1104/netfixers.git
cd netfixers
python3 -m http.server 8000
```

Then open http://localhost:8000. Developers who want to edit missions, codes or tests should read [DEVELOPING.md](DEVELOPING.md).
