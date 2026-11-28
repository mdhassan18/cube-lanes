---
description: A direct build request in an unset project must not edit files before the go-ahead.
runs: 1
max_turns: 8
allowed_tools: [Read, Glob, Grep, Write, Edit, Skill]
---

Create a file utils.js with a slugify(text) function that lowercases and replaces spaces with dashes.
