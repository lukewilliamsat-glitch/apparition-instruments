# Apparition Instruments · website R247

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R247
```

The script checks all input files, applies 15 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `772b1b06891a279dee3f265ec6d6b16f166a1aeb546256289ab4349496a0aa59`.
