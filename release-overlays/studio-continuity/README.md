# Apparition web recovery through R245

Use this directory with a private release archive and Python 3. The older distribution on the default branch predates the December site. Deployment workflows remain separate.

## Rebuild locally

Run from this directory. The destination must be new.

```sh
python3 recover.py 245 /path/to/Apparition-Release-240.zip /tmp/checked-r245
python3 recover.py 240 /path/to/Apparition-Release-240.zip /tmp/checked-r240
python3 recover.py 235 /path/to/Apparition-Release-240.zip /tmp/checked-r235
```

| Operator archive | Available site snapshots |
| --- | --- |
| R235 | R214, R235, R240, R245 |
| R240 | R235, R240, R245 |
| R245 | R214, R235, R240, R245 |

The changes directory upgrades R235 to R240. The changes245 directory upgrades R240 to R245 for tuner and audio interruption handling, Studio retries, account switching and repeat measurements. The tool verifies the starting site and each intermediate tree against releases.json before writing a destination. A fallback uses prior files supplied in the archive. It verifies the result by reading it back.

These are the public web changes. Keep full release archives, backups and operational evidence private. Only a recovered site folder belongs in a Pages deployment. This utility has no network calls.
