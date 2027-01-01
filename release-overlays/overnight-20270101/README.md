# Apparition Instruments · website R254

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R254
```

The script checks all input files, applies 85 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `0f9e472c13ce9434575bd48579c626e9ab536c8c79155037270cda9f20a75af9`.
