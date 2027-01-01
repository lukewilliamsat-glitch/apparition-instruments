# Apparition Instruments · website R255

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R255
```

The script checks all input files, applies 89 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `bbdb12582b12a06a231ceb4e46f07193c15e1305c41c89b034b2fd7257e9b296`.
