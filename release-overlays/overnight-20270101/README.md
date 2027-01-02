# Apparition Instruments · website R268

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R268
```

The script checks all input files, applies 234 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `9693ec685f61d854af92fb2efe03dc6bde332ef3413f35cf76e851afbd79b64a`.
