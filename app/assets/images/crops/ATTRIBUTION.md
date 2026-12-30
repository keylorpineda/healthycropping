# Crop photo attribution

The coffee and banana examples come from training datasets listed in `docs/DATASETS.md`.
The other photographs come from Wikimedia Commons; their license, author, and title were
read from the Commons API (`prop=imageinfo&iiprop=extmetadata|url|size`).
Every image was downscaled (longest edge 720 px) and re-encoded as JPEG for the app.

| File | Title | Creator | License | Source page | Modified |
| --- | --- | --- | --- | --- | --- |
| `coffee.jpg` | BRACOL, whole-leaf image 629 | Krohling, R. A., Esgario, J. G. M., & Ventura, J. A. (2019) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) | https://doi.org/10.17632/yy2k5y8mxg.1 | Cropped, resized, recompressed |
| `cacao.jpg` | Cacao pods | FranHogan | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | https://commons.wikimedia.org/wiki/File:Cacao_pods.jpg | Resized, recompressed |
| `banana.jpg` | Banana Imagery Dataset - Tanzania, image HEALTHY_398 | Mduma, N., & Elinisa, C. (2023) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) | https://doi.org/10.5281/zenodo.7670326 | Resized, recompressed |
| `rust_leaf_sharp.jpg` | Hemileia vastatrix - coffee leaf rust | Smartse | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | https://commons.wikimedia.org/wiki/File:Hemileia_vastatrix_-_coffee_leaf_rust.jpg | Resized, recompressed |
| `leaf_blurry_example.jpg` | Hemileia vastatrix - coffee leaf rust (derivative) | Smartse | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | https://commons.wikimedia.org/wiki/File:Hemileia_vastatrix_-_coffee_leaf_rust.jpg | Resized and artificially blurred (Gaussian blur, radius 9) |

Notes:

- `leaf_blurry_example.jpg` is a synthetic derivative of the same photograph as
  `rust_leaf_sharp.jpg`, made to illustrate the app's blur-quality warning. No
  genuinely out-of-focus leaf photograph with a verifiable open license was found
  on Commons. As a derivative of a CC BY-SA 3.0 work it stays under CC BY-SA 3.0.
- Share-alike applies to adaptations of the CC BY-SA images.
