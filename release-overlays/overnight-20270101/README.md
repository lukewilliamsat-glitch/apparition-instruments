# Apparition Instruments · website R267

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R267
```

The script checks all input files, applies 232 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `953c6a5870cf0f1b6549d6cce5af6edafd5e99ec5319ab99caed3119885e832e`.
