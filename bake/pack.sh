#!/bin/bash
# Packs the Poly Haven scans for the page. Usage: bake/pack.sh <folder with the scans>
# _d: colour with some of the soft shade in it. _n: slope in red and green; roughness, shade or cut-out in blue.
S=$1; O=$(dirname "$0")/../public/a; F="ffmpeg -v error -y"
color() { # name size colour arm quality
  $F -i "$3" -i "$4" -filter_complex "[0:v]scale=$2:$2:flags=lanczos,setsar=1,format=gbrp[c];[1:v]scale=$2:$2:flags=lanczos,setsar=1,format=gbrp,extractplanes=r,lutyuv=y='min(255,val*0.7+80)',split=3[a][b][d];[a][b][d]mergeplanes=0x001020:gbrp[s];[c][s]blend=all_mode=multiply,format=yuvj420p" -q:v "${5:-3}" "$O/$1_d.jpg"; }
slope() { # name size normal other plane quality
  $F -i "$3" -i "$4" -filter_complex "[0:v]scale=$2:$2:flags=lanczos,setsar=1,format=gbrp,extractplanes=r+g[r][g];[1:v]scale=$2:$2:flags=lanczos,setsar=1,format=gbrp,extractplanes=$5[b];[g][b][r]mergeplanes=0x001020:gbrp,format=yuvj444p" -q:v "${6:-4}" "$O/$1_n.jpg"; }
flat() { color "$1" "$3" "$S/$2/Diffuse.jpg" "$S/$2/arm.jpg" "$4" & slope "$1" "$3" "$S/$2/nor_gl.jpg" "$S/$2/arm.jpg" "${5:-g}" "$6" & }
flat cobble cobblestone_floor_08 2048 5 r 6
flat roof clay_roof_tiles_02 2048 5 g 7
flat brick castle_brick_07 1024
flat redbrick red_brick_03 1024
flat smooth painted_plaster_wall 1024
flat worn worn_plaster_wall 1024
wait
flat rubble stone_wall_04 1024
flat boards weathered_brown_planks 1024
flat iron green_metal_rust 512
flat sheet corrugated_iron_02 512
flat soil leafy_grass 1024 6 g 8
flat tweed poly_wool_herringbone 1024 6 g 8
wait
T=$S/fir_tree_01/textures; color fir 1024 $T/fir_tree_01_twig_diff_1k.jpg $T/fir_tree_01_twig_arm_1k.jpg 4 & slope fir 1024 $T/fir_tree_01_twig_nor_gl_1k.jpg $S/fir_tree_01/alpha.png r 3 &
T=$S/island_tree_02/textures; color leaf 1024 $T/island_tree_02_leaves_diff_1k.jpg $T/island_tree_02_leaves_arm_1k.jpg 4 & slope leaf 1024 $T/island_tree_02_leaves_nor_gl_1k.jpg $S/island_tree_02/alpha.png r 3 &
color limb 512 $T/island_tree_02_branches_diff_1k.jpg $T/island_tree_02_branches_arm_1k.jpg 5 & slope limb 512 $T/island_tree_02_branches_nor_gl_1k.jpg $T/island_tree_02_branches_arm_1k.jpg g 6 &
prop() { color $1 $3 $S/$2/textures/$2_diff_1k.jpg $S/$2/textures/$2_arm_1k.jpg 4 & slope $1 $3 $S/$2/textures/$2_nor_gl_1k.jpg "$S/$2/${4:-textures/$2_arm_1k.jpg}" "${5:-g}" 4 & }
prop shrub shrub_02 1024 alpha.png r; prop nettle shrub_03 512 alpha.png r; prop tuft grass_medium_02 1024 alpha.png r; prop weed dandelion_01 512 alpha.png r
wait
prop gazania flower_gazania 512; prop lantern street_lamp_02 512; prop barrel wine_barrel_01 512; prop pot planter_pot_clay 512; prop bench painted_wooden_bench 512
wait
