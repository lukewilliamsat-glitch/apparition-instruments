# Apparition Instruments · website R260

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R260
```

The script checks all input files, applies 108 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `5bb83a680c7eb8ac078a0dad8c37e34aa717941e6edd72c8ae165ad4b059bb4b`.
