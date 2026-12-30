# Crop photo attribution

All photographs come from Wikimedia Commons. License, author, and title were read
from the Commons API (`prop=imageinfo&iiprop=extmetadata|url|size`) for each file.
Every image was downscaled (longest edge 720 px) and re-encoded as JPEG for the app.

| File | Title | Creator | License | Source page | Modified |
| --- | --- | --- | --- | --- | --- |
| `coffee.jpg` | Coffea arabica-fruit and leaves-Enchanting Floral Gardens of Kula-Maui | Forest and Kim Starr | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | https://commons.wikimedia.org/wiki/File:Coffea_arabica-fruit_and_leaves-Enchanting_Floral_Gardens_of_Kula-Maui.jpg | Resized, recompressed |
| `cacao.jpg` | Cacao pods | FranHogan | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | https://commons.wikimedia.org/wiki/File:Cacao_pods.jpg | Resized, recompressed |
| `banana.jpg` | Banana leaf green | Jon Sullivan | Public domain (as recorded on Commons) | https://commons.wikimedia.org/wiki/File:Banana_leaf_green.jpg | Resized, recompressed |
| `rust_leaf_sharp.jpg` | Hemileia vastatrix - coffee leaf rust | Smartse | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | https://commons.wikimedia.org/wiki/File:Hemileia_vastatrix_-_coffee_leaf_rust.jpg | Resized, recompressed |
| `leaf_blurry_example.jpg` | Hemileia vastatrix - coffee leaf rust (derivative) | Smartse | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | https://commons.wikimedia.org/wiki/File:Hemileia_vastatrix_-_coffee_leaf_rust.jpg | Resized and artificially blurred (Gaussian blur, radius 9) |

Notes:

- `leaf_blurry_example.jpg` is a synthetic derivative of the same photograph as
  `rust_leaf_sharp.jpg`, made to illustrate the app's blur-quality warning. No
  genuinely out-of-focus leaf photograph with a verifiable open license was found
  on Commons. As a derivative of a CC BY-SA 3.0 work it stays under CC BY-SA 3.0.
- Share-alike applies to adaptations of the CC BY-SA images.
