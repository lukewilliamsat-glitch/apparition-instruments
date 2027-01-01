# Apparition Instruments · website R264

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R264
```

The script checks all input files, applies 182 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `c670cd5705dc6ef98ed6ddbd2291eaeded1e08c9e4ae327f6711114d4e9ee959`.
