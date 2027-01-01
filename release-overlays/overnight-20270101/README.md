# Apparition Instruments · website R262

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R262
```

The script checks all input files, applies 149 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `a203c5494e8c02ba96b27a424a700d7517d7c13d6290dc6dd62f61cbcf095990`.
