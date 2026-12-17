import re
import requests

MODEL_CONTENT_FETCH_TIMEOUT_SECONDS = 30

def fetch_model_content(url: str) -> dict:
    """
    Fetches the JSON file at the given URL and returns it as a dictionary.
    :param url: URL of the model content JSON file
    :return: Parsed content of the file
    :raises requests.exceptions.Timeout: If connecting or reading takes longer than MODEL_CONTENT_FETCH_TIMEOUT_SECONDS
    :raises requests.exceptions.RequestException: If the request fails or the response has an error status
    :raises ValueError: If the response is not valid JSON or is not a JSON object
    """
    with requests.get(url, timeout=MODEL_CONTENT_FETCH_TIMEOUT_SECONDS) as response:
        response.raise_for_status()
        try:
            content = response.json()
        except ValueError as e:
            raise ValueError(f'Invalid model content at {url}: response is not valid JSON') from e
    if not isinstance(content, dict):
        raise ValueError(f'Invalid model content at {url}: expected a JSON object')
    return content

def fetch_data_models(tier: str, repo_url: str, content_path: str, include_hidden: bool = False) -> list[str]:
    """
    Returns the data model names from the model content file, in file order.
    Mirrors the backend DataModelService.getDataModels() without caching or fallback.
    :param tier: Tier name; stripped of non-alphanumeric characters and lowercased to build the branch in the content URL
    :param repo_url: Base URL of the model content repository
    :param content_path: Path of the content file within the repository
    :param include_hidden: Include models flagged `isHidden` (strictly `true`)
    :return: Names of the model definitions (object-valued entries), excluding hidden ones unless include_hidden
    :raises TypeError: If tier, repo_url or content_path is not a string
    :raises ValueError: If an input is empty, tier has no alphanumeric characters, or the content has no model definitions
    :raises requests.exceptions.RequestException: If the fetch fails (see fetch_model_content)
    """
    if not isinstance(tier, str):
        raise TypeError('Invalid input: tier must be a string')
    if not isinstance(repo_url, str):
        raise TypeError('Invalid input: repo_url must be a string')
    if not isinstance(content_path, str):
        raise TypeError('Invalid input: content_path must be a string')
    if not tier:
        raise ValueError('Invalid input: tier is required')
    if not repo_url:
        raise ValueError('Invalid input: repo_url is required')
    if not content_path:
        raise ValueError('Invalid input: content_path is required')
    tier = re.sub(r'[^a-zA-Z0-9]', '', tier).lower()
    if not tier:
        raise ValueError('Invalid input: tier has no alphanumeric characters')
    url_path_prefix = 'refs/heads'
    content_url = f"{repo_url}/{url_path_prefix}/{tier}/{content_path}"
    content = fetch_model_content(content_url)
    models = {name: model for name, model in content.items() if isinstance(model, dict)}
    if not models:
        raise ValueError(f'Invalid model content at {content_url}: no model definitions found')
    return [name for name, model in models.items() if include_hidden or model.get('isHidden') is not True]
