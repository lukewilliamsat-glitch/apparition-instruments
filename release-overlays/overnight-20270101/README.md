# Apparition Instruments · website R257

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R257
```

The script checks all input files, applies 97 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `090fea4463769a6f30549518580dc1b85b3d6b1c8b2eaa7eb725df00784f80d7`.
