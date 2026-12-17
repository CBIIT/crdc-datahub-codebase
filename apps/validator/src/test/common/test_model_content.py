import pytest
import requests
from unittest.mock import patch
from common.model_content_reader import fetch_data_models, fetch_model_content

# Constants
MOCK_CONTENT = {
    'model-a': {
        'isHidden': False,
    },
    'model-b': {
        'isHidden': True,
    },
    'model-c': {
        'isHidden': False,
    },
    'model-d': {
        'isHidden': True,
    },
}

EXPECTED_DATA_MODELS = ['model-a', 'model-c']

# Successful fetch test cases
data_models_test_cases = [
    {
        'name': 'base case',
        'tier': 'dev',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json',
        'expected_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models/refs/heads/dev/cache/content.json',
        'mock_content': MOCK_CONTENT,
        'expected_data_models': EXPECTED_DATA_MODELS,
    },
    {
        'name': 'no hidden models',
        'tier': 'dev',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json',
        'expected_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models/refs/heads/dev/cache/content.json',
        'mock_content': {
            'model-a': {
                'isHidden': False,
            },
            'model-b': {
                'isHidden': False,
            },
        },
        'expected_data_models': ['model-a', 'model-b'],
    },
    {
        'name': 'formatted tier',
        'tier': 'DEv2',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json',
        'expected_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models/refs/heads/dev2/cache/content.json',
        'mock_content': MOCK_CONTENT,
        'expected_data_models': EXPECTED_DATA_MODELS,
    },
    {
        'name': 'tier with non-alphanumeric characters',
        'tier': 'dev-2',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json',
        'expected_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models/refs/heads/dev2/cache/content.json',
        'mock_content': MOCK_CONTENT,
        'expected_data_models': EXPECTED_DATA_MODELS,
    },
    {
        'name': 'model without isHidden is not hidden',
        'tier': 'dev',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json',
        'expected_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models/refs/heads/dev/cache/content.json',
        'mock_content': {
            'model-a': {},
            'model-b': None,
            'model-c': {'isHidden': True},
        },
        'expected_data_models': ['model-a'],
    },
    {
        'name': 'non-boolean isHidden is not hidden',
        'tier': 'dev',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json',
        'expected_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models/refs/heads/dev/cache/content.json',
        'mock_content': {
            'model-a': {'isHidden': 'false'},
            'model-b': {'isHidden': 1},
            'model-c': {'isHidden': True},
        },
        'expected_data_models': ['model-a', 'model-b'],
    },
    {
        'name': 'include_hidden returns all models',
        'tier': 'dev',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json',
        'expected_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models/refs/heads/dev/cache/content.json',
        'mock_content': MOCK_CONTENT,
        'include_hidden': True,
        'expected_data_models': ['model-a', 'model-b', 'model-c', 'model-d'],
    },
    {
        'name': 'non-object entries ignored',
        'tier': 'dev',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json',
        'expected_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models/refs/heads/dev/cache/content.json',
        'mock_content': {
            'model-a': {},
            'version': '1.0',
            'list': [],
        },
        'expected_data_models': ['model-a'],
    },
    {
        'name': 'all hidden returns empty list',
        'tier': 'dev',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json',
        'expected_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models/refs/heads/dev/cache/content.json',
        'mock_content': {
            'a': {'isHidden': True},
        },
        'expected_data_models': [],
    },
]


@pytest.mark.parametrize('case', data_models_test_cases, ids=lambda case: case.get('name'))
@patch('common.model_content_reader.fetch_model_content')
def test_fetch_data_models(mock_fetch, case):
    mock_fetch.return_value = case.get('mock_content')
    result = fetch_data_models(
        case.get('tier'),
        case.get('repo_url'),
        case.get('content_path'),
        include_hidden=case.get('include_hidden', False),
    )
    assert result == case.get('expected_data_models')
    mock_fetch.assert_called_once_with(case.get('expected_url'))


@pytest.mark.parametrize(
    'mock_content',
    [{}, {'a': 1, 'b': 'x'}],
    ids=['empty object', 'no object-valued entries'],
)
@patch('common.model_content_reader.fetch_model_content')
def test_fetch_data_models_no_model_definitions(mock_fetch, mock_content):
    mock_fetch.return_value = mock_content
    with pytest.raises(ValueError, match='no model definitions found'):
        fetch_data_models('dev', 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models', 'cache/content.json')


# Empty input parameter test cases
invalid_input_test_cases = [
    {
        'name': 'error empty tier',
        'tier': '',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json'
    },
    {
        'name': 'error empty repo url',
        'tier': 'dev',
        'repo_url': '',
        'content_path': 'cache/content.json'
    },
    {
        'name': 'error empty content path',
        'tier': 'dev',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': ''
    },
    {
        'name': 'error tier without alphanumeric characters',
        'tier': '--',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json'
    }
]


@pytest.mark.parametrize('case', invalid_input_test_cases, ids=lambda case: case.get('name'))
def test_invalid_input(case):
    with pytest.raises(ValueError):
        fetch_data_models(case.get('tier'), case.get('repo_url'), case.get('content_path'))


# Invalid input type test cases
invalid_input_type_test_cases = [
    {
        'name': 'error invalid tier type',
        'tier': 1,
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json'
    },
    {
        'name': 'error invalid repo url type',
        'tier': 'dev',
        'repo_url': 1,
        'content_path': 'cache/content.json'
    },
    {
        'name': 'error invalid content path type',
        'tier': 'dev',
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 1
    },
    {
        'name': 'error falsy tier type',
        'tier': 0,
        'repo_url': 'https://raw.githubusercontent.com/CBIIT/crdc-datahub-models',
        'content_path': 'cache/content.json'
    }
]

@pytest.mark.parametrize('case', invalid_input_type_test_cases, ids=lambda case: case.get('name'))
def test_invalid_input_type(case):
    with pytest.raises(TypeError):
        fetch_data_models(case.get('tier'), case.get('repo_url'), case.get('content_path'))


# fetch_model_content tests
CONTENT_URL = 'https://example.com/content.json'


@patch('common.model_content_reader.requests.get')
def test_fetch_model_content_success(mock_get):
    response = mock_get.return_value.__enter__.return_value
    response.json.return_value = MOCK_CONTENT
    assert fetch_model_content(CONTENT_URL) == MOCK_CONTENT
    response.raise_for_status.assert_called_once()


@patch('common.model_content_reader.requests.get')
def test_fetch_model_content_http_error(mock_get):
    response = mock_get.return_value.__enter__.return_value
    response.raise_for_status.side_effect = requests.exceptions.HTTPError('404')
    with pytest.raises(requests.exceptions.HTTPError):
        fetch_model_content(CONTENT_URL)


@patch('common.model_content_reader.requests.get')
def test_fetch_model_content_invalid_json(mock_get):
    response = mock_get.return_value.__enter__.return_value
    response.json.side_effect = ValueError('not json')
    with pytest.raises(ValueError):
        fetch_model_content(CONTENT_URL)


@patch('common.model_content_reader.requests.get')
def test_fetch_model_content_not_an_object(mock_get):
    response = mock_get.return_value.__enter__.return_value
    response.json.return_value = ['model-a']
    with pytest.raises(ValueError):
        fetch_model_content(CONTENT_URL)
