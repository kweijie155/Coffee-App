# The text reader's files

The app reads the text on a coffee bag on the phone itself. These files do that
work. They are downloaded the first time a photo is used and then kept on the
phone, so a photo never leaves it.

| File | What it does | Where it comes from |
|---|---|---|
| `find-ppocrv6-tiny.onnx.gz` | finds where there is text in the photo | PaddleOCR, model PP-OCRv6 tiny, detection |
| `read-ppocrv6-tiny.onnx.gz` | reads one line of text | PaddleOCR, model PP-OCRv6 tiny, recognition |
| `letters-ppocrv6-tiny.txt` | the 6,905 letters the second model knows, one per line | the dictionary of the same model |
| `runtime-<version>.wasm.gz` | runs the two models | ONNX Runtime Web (MIT), added by the build, see `vite.config.ts` |

The models are from the npm package `@arcships/light-ocr-model-ppocrv6-tiny` 0.1.0,
which publishes the official PaddlePaddle models with their checksums. They are
unchanged, only packed with gzip. `src/reader/files.test.ts` compares the checksums.

PaddleOCR is under the Apache License 2.0, see `LICENSE.txt`.

Good to know: this model reads English, Chinese and most languages with Latin
letters. It wasn't made for Japanese: characters that Japanese shares with Chinese
are read, katakana and hiragana aren't.
