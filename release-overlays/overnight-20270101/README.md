# Apparition Instruments · website R256

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R256
```

The script checks all input files, applies 95 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `6cbc6b63604ef7fffa405113b652a52e72d511f58d53e63d9a50cf20344aeba0`.
