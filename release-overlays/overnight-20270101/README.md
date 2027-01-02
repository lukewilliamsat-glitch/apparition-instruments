# Apparition Instruments · website R266

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R266
```

The script checks all input files, applies 231 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `2571daafe9c80babf0a5df8fd3af37d15c23118570f9ca8d994509314e6babc9`.
