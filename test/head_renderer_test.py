"""Run with python3 -m unittest discover -s test -p '*_test.py'."""
import base64, importlib.util, json, unittest
from pathlib import Path
from PIL import Image
spec=importlib.util.spec_from_file_location('heads',Path(__file__).resolve().parents[1]/'scripts/build_head_atlas.py')
heads=importlib.util.module_from_spec(spec)
spec.loader.exec_module(heads)

class HeadRendererTests(unittest.TestCase):
    def test_texture_url_validation(self):
        def skin(url):
            return {'value':base64.b64encode(json.dumps({'textures':{'SKIN':{'url':url}}}).encode()).decode()}
        digest='a'*64
        self.assertEqual(heads.texture_hash(skin('http://textures.minecraft.net/texture/'+digest)),digest)
        unpadded=skin('http://textures.minecraft.net/texture/'+digest)
        unpadded['value']=unpadded['value'].rstrip('=')
        self.assertEqual(heads.texture_hash(unpadded),digest)
        for url in ['https://example.com/texture/'+digest,'https://textures.minecraft.net/texture/../../foo','https://textures.minecraft.net/texture/'+digest+'?other=1']:
            self.assertIsNone(heads.texture_hash(skin(url)))
        self.assertIsNone(heads.texture_hash({'value':'invalid'}))

    def test_gui_rotation_shows_front_and_one_side_not_the_back(self):
        skin=Image.new('RGBA',(64,64))
        skin.paste((255,0,0,255),(8,8,16,16))
        skin.paste((0,255,0,255),(40,8,48,16))
        skin.paste((0,0,255,255),(0,8,8,16))
        skin.paste((255,255,0,255),(24,8,32,16))
        out=heads.render_head(skin)
        self.assertEqual(out.getpixel((0,0)),(0,0,0,0))
        pixels=[out.getpixel((x,y)) for y in range(64) for x in range(64)]
        self.assertIn((0,224,0,255),pixels)
        self.assertIn((0,0,178,255),pixels)
        self.assertNotIn((255,255,0,255),pixels)
        self.assertRaises(ValueError,heads.render_head,Image.new('RGBA',(32,32)))

    def test_custom_side_uv_prevents_duplicated_dragon_eyes(self):
        skin=Image.new('RGBA',(64,64))
        skin.paste((255,0,0,255),(8,8,16,16))
        skin.paste((255,0,0,255),(0,8,8,16))
        skin.paste((0,0,255,255),(24,8,32,16))
        digest='1e0329f42192ee7c1a0c704f82dbbbe7c00fbfa3f020c1067a208630b991b988'
        side_uv=heads.SIDE_UV_OVERRIDES[digest]
        self.assertEqual(side_uv,((24,8,32,16),(56,8,64,16)))
        out=heads.render_head(skin,side_uv)
        self.assertIn((0,0,178,255),[out.getpixel((x,y)) for y in range(64) for x in range(33,64)])
        self.assertNotIn((224,0,0,255),[out.getpixel((x,y)) for y in range(64) for x in range(33,64)])

    def test_side_uv_keeps_hair_at_back_for_all_custom_heads(self):
        skin=Image.new('RGBA',(64,64))
        skin.paste((255,0,0,255),(0,8,1,16))
        skin.paste((0,0,255,255),(7,8,8,16))
        out=heads.render_head(skin,output_size=256)
        self.assertEqual(out.getpixel((218,144)),(178,0,0,255))
        self.assertEqual(out.getpixel((134,144)),(0,0,178,255))

    def test_high_resolution_edges_are_antialiased(self):
        skin=Image.new('RGBA',(64,64),(255,255,255,255))
        out=heads.render_head(skin,output_size=256)
        self.assertEqual(out.size,(256,256))
        self.assertTrue(any(0<a<255 for a in out.getchannel('A').getdata()))
        self.assertEqual(out.getpixel((0,0)),(0,0,0,0))

