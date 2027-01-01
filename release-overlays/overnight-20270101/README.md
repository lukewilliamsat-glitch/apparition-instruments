# Apparition Instruments · website R258

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R258
```

The script checks all input files, applies 98 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `1193f43cb504915b0d7df1bdaa40bc41b71c3b42a8a6d97b59523851984e0043`.
