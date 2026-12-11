import pytest
import requests
from unittest.mock import MagicMock, patch
from common.api_client import APIInvoker


@patch('common.api_client.get_logger')
@patch('common.api_client.requests.get')
def test_get_all_data_elements_v2_continues_after_per_model_errors(mock_get, mock_get_logger):
    """A 200+errors or non-200 response for one model appends None and does not drop other models' results."""
    mock_get_logger.return_value = MagicMock()

    resp_ok_1 = MagicMock(status_code=200)
    resp_ok_1.json.return_value = [{"a": 1}]

    resp_graphql_err = MagicMock(status_code=200)
    resp_graphql_err.json.return_value = {"errors": [{"message": "unknown model"}]}

    resp_500 = MagicMock(status_code=500)

    resp_ok_2 = MagicMock(status_code=200)
    resp_ok_2.json.return_value = [{"b": 2}]

    mock_get.side_effect = [resp_ok_1, resp_graphql_err, resp_500, resp_ok_2]

    client = APIInvoker({})
    urls = [
        "https://sts.example.com/v1/property/model1",
        "https://sts.example.com/v1/property/unknown",
        "https://sts.example.com/v1/property/broken",
        "https://sts.example.com/v1/property/model2",
    ]

    result = client.get_all_data_elements_v2(urls)

    assert result == [[{"a": 1}], None, None, [{"b": 2}]]


@patch('common.api_client.get_logger')
@patch('common.api_client.requests.get')
def test_get_all_data_elements_v2_transport_error_returns_none(mock_get, mock_get_logger):
    """Transport failures return None."""
    mock_get_logger.return_value = MagicMock()
    mock_get.side_effect = requests.exceptions.ConnectionError("connection failed")

    client = APIInvoker({})
    result = client.get_all_data_elements_v2(["https://sts.example.com/v1/property/model1"])

    assert result is None
