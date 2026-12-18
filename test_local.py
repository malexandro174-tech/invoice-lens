import unittest, local
from unittest.mock import patch
class TestLocal(unittest.TestCase):
    @patch('local.ollama')
    def test_row(self, mock):
        mock.side_effect=[{'models':[{'name':'qwen3.5:0.8b'}]},{'message':{'content':'Кабель м 12 250 3200'}}]
        result=local.ask('qwen3.5:0.8b','iVBORw0KGgo=')
        self.assertIn('3200',result['text'])
        self.assertFalse(mock.call_args.args[1]['think'])
    @patch('local.ollama')
    def test_remote_blocked(self, mock):
        mock.return_value={'models':[{'name':'qwen3.5:0.8b','remote_host':'example.org'},{'name':'cloud'}]}
        self.assertEqual(local.models(),[])
    @patch('local.models',return_value=[])
    def test_unknown(self, mock):
        with self.assertRaises(ValueError): local.ask('other','')
